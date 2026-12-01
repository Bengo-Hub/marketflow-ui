"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { customAgentsApi, type PlannerSettings } from "@/lib/api/custom-agents";
import { apiError } from "@/lib/api/marketing-os";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PLATFORMS = ["facebook", "instagram", "tiktok", "youtube", "whatsapp", "linkedin"];
const ANY = "any";

export interface PlannerAgent {
  id: string;
  name: string;
  metadata?: { kind?: string; planner?: Partial<PlannerSettings> };
}

/** Builds the planner settings the API takes from the dialog's fields. */
export function plannerPayload(weekday: number, time: string, handoff: string, platforms: string[]): PlannerSettings {
  const out: PlannerSettings = { weekday, time };
  if (handoff && handoff !== ANY) out.handoff_agent_id = handoff;
  if (platforms.length > 0) out.platforms = platforms;
  return out;
}

/** Makes an agent the weekly content planner (Sprint 20 #84). */
export function PlannerDialog({ agent, autopilots, open, onOpenChange }: {
  agent: PlannerAgent;
  autopilots: PlannerAgent[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const saved = agent.metadata?.planner ?? {};
  const [weekday, setWeekday] = useState(saved.weekday ?? 1);
  const [time, setTime] = useState(saved.time ?? "08:00");
  const [handoff, setHandoff] = useState(saved.handoff_agent_id ?? ANY);
  const [platforms, setPlatforms] = useState<string[]>(saved.platforms ?? []);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => customAgentsApi.putPlanner(agent.id, plannerPayload(weekday, time, handoff, platforms)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["custom-agents"] });
      toast.success(`${agent.name} now plans your content every week`);
      onOpenChange(false);
    },
    onError: (e) => toast.error(apiError(e, "Could not save the planner")),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan content every week</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2 text-sm">
          <p className="text-muted-foreground">
            Once a week {agent.name} plans next week&apos;s posts from your catalogue and what has worked so far. You approve the
            calendar first; then its ad ideas go to your ad autopilot as drafts, and each draft waits for your approval too.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={String(weekday)} onValueChange={(v) => setWeekday(Number(v))}>
              <SelectTrigger className="w-36" aria-label="Day"><SelectValue /></SelectTrigger>
              <SelectContent>
                {WEEKDAYS.map((d, i) => <SelectItem key={d} value={String(i)}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground">at</span>
            <Input type="time" className="w-28" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium">Ad autopilot that makes the drafts</span>
            <Select value={handoff} onValueChange={(v) => setHandoff(v ?? ANY)}>
              <SelectTrigger aria-label="Ad autopilot"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>My only ad autopilot that is on</SelectItem>
                {autopilots.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium">Platforms (none ticked lets the planner choose)</legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {PLATFORMS.map((p) => (
                <label key={p} className="flex items-center gap-2 capitalize">
                  <Checkbox
                    checked={platforms.includes(p)}
                    onCheckedChange={(v) => setPlatforms((list) => (v ? [...list, p] : list.filter((x) => x !== p)))}
                  />
                  {p}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-muted-foreground">Each weekly plan uses 1 AI credit. Needs a plan with Autopilot.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
