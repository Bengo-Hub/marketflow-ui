"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { toast } from "sonner";
import { SafeMarkdown } from "@/components/safe-markdown";
import { ReviewNotes } from "@/components/review-notes";
import { Check, Copy, Eraser, MessageSquare, RotateCcw, Send, Square, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BrandMark } from "@/components/landing/brand-mark";
import { TodayPromptsRow } from "@/components/marketing-os/today-prompts";
import { ConfirmDialog, PageHeader, ToneBadge } from "@/components/ui-kit";
import { useTenantProfile } from "@/hooks/use-tenant-profile";
import { BrandImagesRequired } from "@/components/media/brand-images-required";
import { isBrandImagesRequired } from "@/lib/api/brand-images";
import { useCreateBrief } from "@/hooks/use-creative";
import { marketingOsApi, type AskResponse } from "@/lib/api/marketing-os";
import { isCreditsExhausted } from "@/lib/api/credits-exhausted";
import { apiErrorMessage } from "@/lib/api/errors";
import { studioHref } from "@/lib/studio/handoff";
import { postSeed, posterSeedFromPost, splitNeeds } from "@/lib/studio/post-seed";
import { teamHandoff } from "@/lib/studio/team-handoff";
import { ChatError, INTENT_LABEL, MAX_QUESTION, clearSession, deleteTurn, phaseFor, rateTurn, teamChat, type ChatMeta } from "@/lib/api/chat";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  meta?: ChatMeta;
  /** Marketing-law notes on this answer, shown under it (advice only). */
  reviewNotes?: string[];
  streaming?: boolean;
  error?: { text: string; credits?: boolean };
  /** Position of this answer in the stored conversation (0-based); unset when the server never stored it. */
  turn?: number;
  /** The rating given to this answer, if any. */
  rating?: "up" | "down";
  /** What the marketing team is doing on this turn ("Reading your request"), while it works. */
  progress?: string;
  /** The team's answer, for its Studio hand-offs. */
  result?: AskResponse;
}

/**
 * The chat's way into the Studio (item 38): the same hand-offs as the Marketing team page, each
 * landing on the brief with the right tab open and the steps shown. Nothing is posted here.
 */
function StudioActions({ orgSlug, res }: { orgSlug: string; res: AskResponse }) {
  const router = useRouter();
  const createBrief = useCreateBrief();
  const h = teamHandoff(res);
  const open = (id: string, make: "poster" | "video") => {
    toast.success("Opening in the Studio");
    router.push(studioHref(orgSlug, id, { make, from: "chat" }));
  };
  const video = useMutation({
    mutationFn: (runId: string) => marketingOsApi.makeMedia(runId),
    onSuccess: (m) => {
      toast.success("Opening in the Studio with your request filled in.");
      router.push(studioHref(orgSlug, m.studio_path, { make: "video", from: "chat" }));
    },
  });
  const drafts = useMutation({
    mutationFn: async () => {
      const ids: string[] = [];
      for (const p of h.posts) {
        const seed = postSeed(p);
        if (!seed) continue;
        const hook = typeof p.hook === "string" ? p.hook : "";
        const b = await createBrief.mutateAsync({
          title: (splitNeeds(hook).body || seed.caption.split("\n")[0]).slice(0, 120) || "Post from the marketing team",
          objective: "awareness",
          metadata: { post_seed: seed, poster_seed: posterSeedFromPost(seed, hook) },
        });
        ids.push(b.id);
      }
      return ids;
    },
    onSuccess: (ids) => {
      if (ids.length === 0) return;
      if (ids.length > 1) toast.info(`${ids.length} posts are drafts in the Studio. This is the first; the others are in the Studio list.`);
      open(ids[0], "poster");
    },
  });
  if (!h.videoRunId && !h.poster && h.posts.length === 0) return null;
  const err = video.error ?? drafts.error;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        {h.videoRunId && (
          <Button size="sm" disabled={video.isPending} onClick={() => video.mutate(h.videoRunId!)}>
            {video.isPending ? "Opening..." : "Make the video in the Studio"}
          </Button>
        )}
        {h.poster && (
          <Button
            size="sm"
            variant={h.videoRunId ? "outline" : "default"}
            disabled={createBrief.isPending}
            onClick={() =>
              createBrief.mutate(
                { title: h.poster!.headline || "Poster from the marketing team", objective: "awareness", metadata: { poster_seed: h.poster } },
                { onSuccess: (b) => open(b.id, "poster") },
              )
            }
          >
            Make this poster in the Studio
          </Button>
        )}
        {h.posts.length > 0 && (
          <Button size="sm" variant={h.videoRunId || h.poster ? "outline" : "default"} disabled={drafts.isPending} onClick={() => drafts.mutate()}>
            {drafts.isPending ? "Making drafts..." : "Schedule these posts"}
          </Button>
        )}
      </div>
      {/* No dead ends: credits and pictures each say what to do. */}
      {isCreditsExhausted(err) && <BuyCreditsBadge inline message="Making the video needs AI credits." />}
      <BrandImagesRequired error={video.error} />
      {err && !isCreditsExhausted(err) && !isBrandImagesRequired(err) && (
        <p className="text-xs text-destructive">{apiErrorMessage(err, "Could not open it in the Studio")}</p>
      )}
    </div>
  );
}

const FLP_PROMPTS = [
  "What is Forever Aloe Vera Gel good for?",
  "Explain the C9 programme in simple words",
  "Write a WhatsApp status for Argi+",
  "Draft a Facebook post inviting people to join my team",
];
const GENERIC_PROMPTS = [
  "Write a WhatsApp broadcast for this week's offer",
  "Draft three Facebook post ideas for my business",
  "How many new leads did I get this week?",
  "Write a follow-up message for a customer who went quiet",
];

function Answer({
  m,
  orgSlug,
  onRetry,
  onDelete,
  onRate,
}: {
  m: Message;
  orgSlug: string;
  onRetry: () => void;
  onDelete: () => void;
  onRate: (helpful: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(m.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex gap-3">
      <BrandMark className="mt-0.5 h-8 w-8 rounded-lg" />
      <div className="min-w-0 max-w-[85%] flex-1">
        <div className="rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3 text-sm shadow-soft">
          {m.error ? (
            <div className="space-y-2">
              <p className="text-destructive">{m.error.text}</p>
              <div className="flex flex-wrap gap-2">
                {m.error.credits ? (
                  <BuyCreditsBadge inline />
                ) : (
                  <Button size="sm" variant="outline" onClick={onRetry}><RotateCcw /> Try again</Button>
                )}
                <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 /> Remove</Button>
              </div>
            </div>
          ) : m.content ? (
            <div className="prose prose-sm max-w-none leading-relaxed dark:prose-invert [&_a]:text-primary [&_p]:my-1.5 [&_pre]:rounded-lg [&_pre]:bg-muted">
              <SafeMarkdown>{m.content}</SafeMarkdown>
              {!m.streaming && <ReviewNotes notes={m.reviewNotes} />}
              {!m.streaming && m.result && <StudioActions orgSlug={orgSlug} res={m.result} />}
            </div>
          ) : (
            <p className="text-muted-foreground" aria-live="polite">{m.progress ?? phaseFor(m.meta?.intent)}...</p>
          )}
        </div>
        {!m.streaming && m.content && !m.error && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
            {m.meta?.intent && INTENT_LABEL[m.meta.intent] && <ToneBadge>{INTENT_LABEL[m.meta.intent]}</ToneBadge>}
            {(m.meta?.sources ?? 0) > 0 && <ToneBadge tone="info">From {m.meta!.sources} of your {m.meta!.sources === 1 ? "fact" : "facts"} and answers</ToneBadge>}
            {m.turn !== undefined && (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="ml-auto"
                  aria-label="Helpful answer"
                  aria-pressed={m.rating === "up"}
                  title="Helpful. It is suggested as a common question under Facts and answers."
                  onClick={() => onRate(true)}
                >
                  <ThumbsUp className={m.rating === "up" ? "fill-current text-primary" : undefined} />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Not helpful" aria-pressed={m.rating === "down"} onClick={() => onRate(false)}>
                  <ThumbsDown className={m.rating === "down" ? "fill-current text-destructive" : undefined} />
                </Button>
              </>
            )}
            <Button variant="ghost" size="icon-sm" className={m.turn === undefined ? "ml-auto" : undefined} aria-label="Copy answer" onClick={copy}>{copied ? <Check /> : <Copy />}</Button>
            <Button variant="ghost" size="icon-sm" aria-label="Delete this question and answer" onClick={onDelete}><Trash2 /></Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const profile = useTenantProfile();
  const businessType = profile.data?.business_type;
  const prompts = businessType === "flp" ? FLP_PROMPTS : GENERIC_PROMPTS;

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<string | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const idRef = useRef(0);
  const turnsRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const patch = (id: number, p: Partial<Message>) => setMessages((all) => all.map((m) => (m.id === id ? { ...m, ...p } : m)));

  const ask = async (raw: string) => {
    const question = raw.trim().slice(0, MAX_QUESTION);
    if (!question || busy) return;
    setInput("");
    // marketflow-ai creates a session under a new client id (e4daad5), so memory starts from the first turn.
    sessionRef.current ??= crypto.randomUUID();
    const aid = ++idRef.current;
    setMessages((all) => [...all, { id: ++idRef.current, role: "user", content: question }, { id: aid, role: "assistant", content: "", streaming: true }]);
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      // Every signed-in chat goes through the Marketing team (owner 2026-11-30): Vera answers
      // herself when she can (inside the free chat allowance) and brings in a specialist when
      // the request needs one. The page's own session keeps this page's turn numbers.
      await teamChat(
        { question, sessionId: sessionRef.current, businessType },
        {
          onMeta: (meta) => {
            if (meta.session_id) sessionRef.current = meta.session_id;
            patch(aid, { meta });
          },
          onProgress: (progress) => patch(aid, { progress }),
          onText: (content) => patch(aid, { content }),
          onReview: (reviewNotes) => patch(aid, { reviewNotes }),
          onResult: (result) => patch(aid, { result }),
        },
        controller.signal,
      );
      // A completed answer is stored server-side as the next turn of the session.
      patch(aid, { streaming: false, turn: turnsRef.current++ });
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setMessages((all) => all.map((m) => (m.id === aid ? { ...m, streaming: false, content: m.content || "Stopped." } : m)));
      } else {
        const credits = e instanceof ChatError && e.status === 402;
        patch(aid, { streaming: false, error: { text: (e as Error).message || "The assistant could not answer. Try again.", credits } });
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const retry = (aid: number) => {
    const idx = messages.findIndex((m) => m.id === aid);
    const q = messages[idx - 1]?.content;
    setMessages((all) => all.filter((m) => m.id !== aid && m.id !== messages[idx - 1]?.id));
    if (q) void ask(q);
  };

  /** Removes one question and its answer, from the stored conversation too when it was stored. */
  const remove = (aid: number) => {
    const idx = messages.findIndex((m) => m.id === aid);
    const answer = messages[idx];
    const question = messages[idx - 1];
    if (!answer) return;
    if (answer.turn !== undefined && sessionRef.current) {
      void deleteTurn(orgSlug, sessionRef.current, answer.turn);
      turnsRef.current = Math.max(0, turnsRef.current - 1);
    }
    const gone = answer.turn;
    setMessages((all) =>
      all
        .filter((m) => m.id !== aid && m.id !== question?.id)
        .map((m) => (gone !== undefined && m.turn !== undefined && m.turn > gone ? { ...m, turn: m.turn - 1 } : m)),
    );
  };

  /** Rates a stored answer. The mark shows at once and is taken back if saving fails. */
  const rate = (aid: number, helpful: boolean) => {
    const answer = messages.find((m) => m.id === aid);
    if (!answer || answer.turn === undefined || !sessionRef.current) return;
    const before = answer.rating;
    patch(aid, { rating: helpful ? "up" : "down" });
    rateTurn(orgSlug, sessionRef.current, answer.turn, helpful).then(
      () => {
        if (helpful && before !== "up") toast.success("Thanks. It is suggested as a common question under Facts and answers.");
      },
      () => {
        patch(aid, { rating: before });
        toast.error("The rating could not be saved. Try again.");
      },
    );
  };

  /** Erases the whole conversation and starts a new one. */
  const clearChat = () => {
    abortRef.current?.abort();
    if (sessionRef.current) void clearSession(orgSlug, sessionRef.current);
    sessionRef.current = undefined;
    turnsRef.current = 0;
    setMessages([]);
    setClearing(false);
  };

  return (
    <div className="flex h-[calc(100dvh-12.5rem)] min-h-105 flex-col gap-4 md:h-[calc(100dvh-8.5rem)]">
      <PageHeader
        icon={<MessageSquare />}
        title="Ask the team"
        description="Ask your marketing team about your products and leads, or have a post or message drafted for you."
        actions={messages.length > 0 && <Button variant="outline" disabled={busy} onClick={() => setClearing(true)}><Eraser /> Clear chat</Button>}
      />

      <section className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.25rem]">
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col justify-center gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">What do you need today?</h2>
                <p className="text-sm text-muted-foreground">Answers come from your facts and answers. Pick one to start, or type your own.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {prompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void ask(q)}
                    className="rounded-xl border border-border bg-background/70 px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent active:scale-[0.99]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{m.content}</p>
                </div>
              ) : (
                <Answer key={m.id} m={m} orgSlug={orgSlug} onRetry={() => retry(m.id)} onDelete={() => remove(m.id)} onRate={(helpful) => rate(m.id, helpful)} />
              ),
            )
          )}
          <div ref={endRef} />
        </div>

        <form
          className="border-t border-border bg-background/70 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
        >
          {!input.trim() && !busy && <TodayPromptsRow className="mx-auto mb-2 max-w-3xl" maxLength={MAX_QUESTION} onPick={setInput} />}
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <Textarea
              aria-label="Your message"
              rows={1}
              maxLength={MAX_QUESTION}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              placeholder="Type a question or ask for a post"
              className="max-h-40 min-h-11 resize-none text-base sm:text-sm"
            />
            {busy ? (
              <Button type="button" size="icon" variant="outline" className="size-11 shrink-0" aria-label="Stop" onClick={() => abortRef.current?.abort()}><Square /></Button>
            ) : (
              <Button type="submit" size="icon" className="size-11 shrink-0" aria-label="Send" disabled={!input.trim()}><Send /></Button>
            )}
          </div>
          {input.length > MAX_QUESTION - 100 && <p className="mx-auto mt-1 max-w-3xl text-right text-xs text-muted-foreground tabular">{input.length}/{MAX_QUESTION}</p>}
        </form>
      </section>

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Clear this chat?"
        description="Every question and answer here is erased, and the assistant forgets this conversation. This cannot be undone."
        confirmLabel="Clear chat"
        onConfirm={clearChat}
      />
    </div>
  );
}
