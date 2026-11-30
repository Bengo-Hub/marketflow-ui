"use client";

import { useState } from "react";
import { Braces, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field, ToneBadge } from "@/components/ui-kit";
import { sectionFor, type ConfigItem } from "@/lib/service-config-sections";
import { currencyFromKey, parseBool, prettyJson, toggleBool, validateValue, type ValueKind } from "@/lib/service-config-values";

export const KEY_RE = /^[a-z0-9_.-]{2,100}$/;

export type SettingDraft = { mode: "new" } | { mode: "edit"; item: ConfigItem };

/**
 * The kind the editor checks against. An existing setting keeps its kind; a new one is free text
 * in a text area, checked as JSON once it starts with { or [, so the editor never swaps mid-typing.
 */
function editKind(item: ConfigItem | null, value: string): ValueKind {
  if (!item) return /^\s*[[{]/.test(value) ? "json" : "text";
  if (item.kind === "empty" || item.kind === "secret") return "text";
  return item.kind;
}

/**
 * Add or edit one setting. The editor follows the value's type: on and off for switches, a
 * monospaced editor with a format button and live checks for JSON, a hidden field for secrets.
 */
export function SettingDialog({
  draft,
  onClose,
  onSave,
  saving,
  tenantName,
}: {
  draft: SettingDraft | null;
  onClose: () => void;
  onSave: (body: { key: string; value: string; description?: string }) => void;
  saving: boolean;
  /** Set on the Tenant overrides tab: the tenant the save applies to. */
  tenantName?: string;
}) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        {draft && (
          <DialogBody
            key={draft.mode === "edit" ? draft.item.key : "new"}
            draft={draft}
            onClose={onClose}
            onSave={onSave}
            saving={saving}
            tenantName={tenantName}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DialogBody({
  draft,
  onClose,
  onSave,
  saving,
  tenantName,
}: {
  draft: SettingDraft;
  onClose: () => void;
  onSave: (body: { key: string; value: string; description?: string }) => void;
  saving: boolean;
  tenantName?: string;
}) {
  const item = draft.mode === "edit" ? draft.item : null;
  const [key, setKey] = useState("");
  // A secret is never put back in the box: the owner types the new value.
  // JSON opens pretty-printed so it can be read and edited by line.
  const [value, setValue] = useState(item && !item.secret ? (item.kind === "json" ? prettyJson(item.value) : item.value) : "");
  const [description, setDescription] = useState(item?.row?.description ?? "");
  const [showSecret, setShowSecret] = useState(false);

  const k = item?.key ?? key;
  const kind = editKind(item, value);
  const keyError = !item && key && !KEY_RE.test(key) ? "Lowercase letters, digits, dot, dash or underscore, 2 to 100 long." : null;
  const valueError = value ? validateValue(value, kind) ?? item?.known?.validate?.(value) ?? null : null;
  const sameValue = item ? (kind === "json" ? sameJson(value, item.value) : value.trim() === item.value.trim()) : false;
  const unchanged = !!item && !item.secret && item.source !== "builtin" && sameValue && description === (item.row?.description ?? "");
  const canSave = !!k && !keyError && !!value.trim() && !valueError && !unchanged && !saving;
  const section = k ? sectionFor(k, item?.secret) : null;
  const currency = currencyFromKey(k);

  const save = () => {
    if (!canSave) return;
    onSave({ key: k, value: value.trim(), description: description.trim() || undefined });
  };

  const scopeNote = tenantName
    ? item?.source === "override"
      ? `Changes ${tenantName}'s override. Other tenants are not affected.`
      : `Saves an override for ${tenantName}. Other tenants keep the platform default.`
    : "Changes the platform default for every tenant without an override.";

  return (
    <>
      <DialogHeader>
        <DialogTitle>{item ? item.label : "Add setting"}</DialogTitle>
        <DialogDescription>{scopeNote}</DialogDescription>
      </DialogHeader>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {item ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-3 py-2">
            <code className="min-w-0 break-all font-mono text-xs">{item.key}</code>
            {section && <ToneBadge>{section.title}</ToneBadge>}
            {item.secret && <ToneBadge tone="warning">Secret</ToneBadge>}
          </div>
        ) : (
          <Field
            label="Key"
            required
            error={keyError}
            htmlFor="sc-key"
            hint={section && !keyError ? `Shows in ${section.title}.` : "For example lead_response.alert_window."}
          >
            <Input
              id="sc-key"
              value={key}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              onChange={(e) => setKey(e.target.value.trim())}
              placeholder="section.setting_name"
            />
          </Field>
        )}

        <ValueEditor
          kind={kind}
          value={value}
          setValue={setValue}
          secret={!!item?.secret}
          showSecret={showSecret}
          setShowSecret={setShowSecret}
          multiline={!item || !!item.known?.multiline}
          currency={currency}
          error={valueError}
          hint={valueHint(item)}
        />

        <Field label="Description" htmlFor="sc-desc" hint="What the setting does, shown under its name.">
          <Input id="sc-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSave}>
            {saving ? "Saving..." : tenantName && item?.source !== "override" ? "Save override" : "Save setting"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

/** True when both texts hold the same JSON, whatever the spacing. */
function sameJson(a: string, b: string): boolean {
  try {
    return JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
  } catch {
    return a.trim() === b.trim();
  }
}

function valueHint(item: ConfigItem | null): string | undefined {
  if (!item) return "Text, a number, true or false, a duration like 24h, a comma list or JSON.";
  if (item.secret) return "The current value is never shown here. Type the new value to replace it.";
  const parts = [item.known?.hint, item.source === "builtin" && item.known ? `Built-in default: ${item.known.fallback || "empty"}.` : ""];
  return parts.filter(Boolean).join(" ") || undefined;
}

function ValueEditor({
  kind,
  value,
  setValue,
  secret,
  showSecret,
  setShowSecret,
  multiline,
  currency,
  error,
  hint,
}: {
  kind: ValueKind;
  value: string;
  setValue: (v: string) => void;
  secret: boolean;
  showSecret: boolean;
  setShowSecret: (v: boolean) => void;
  multiline: boolean;
  currency: string | null;
  error: string | null;
  hint?: string;
}) {
  if (secret) {
    return (
      <Field label="New value" required htmlFor="sc-value" error={error} hint={hint}>
        <div className="flex gap-2">
          <Input
            id="sc-value"
            type={showSecret ? "text" : "password"}
            autoComplete="new-password"
            spellCheck={false}
            className="font-mono"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={showSecret ? "Hide value" : "Show value"}
            onClick={() => setShowSecret(!showSecret)}
          >
            {showSecret ? <EyeOff /> : <Eye />}
          </Button>
        </div>
      </Field>
    );
  }

  if (kind === "bool") {
    const on = parseBool(value) ?? false;
    const onWord = on ? value.trim().toLowerCase() : toggleBool(value);
    const offWord = on ? toggleBool(value) : value.trim().toLowerCase();
    return (
      <Field label="Value" hint={hint} error={error}>
        <CapsuleTabs<string>
          label="Value"
          value={value.trim().toLowerCase()}
          onChange={setValue}
          options={[
            { value: onWord, label: `On (${onWord})` },
            { value: offWord, label: `Off (${offWord})` },
          ]}
        />
      </Field>
    );
  }

  if (kind === "json" || multiline) {
    let pretty: string | null = null;
    if (kind === "json" && !error) pretty = prettyJson(value);
    return (
      <Field
        label="Value"
        required
        htmlFor="sc-value"
        error={error}
        hint={hint}
        action={
          kind === "json" ? (
            <Button type="button" variant="ghost" size="sm" disabled={!pretty || pretty === value} onClick={() => pretty && setValue(pretty)}>
              <Braces />
              Format JSON
            </Button>
          ) : undefined
        }
      >
        <Textarea
          id="sc-value"
          rows={kind === "json" || value.length > 200 ? 12 : 4}
          spellCheck={false}
          className="max-h-[50dvh] font-mono text-xs leading-relaxed"
          value={value}
          aria-invalid={!!error}
          onChange={(e) => setValue(e.target.value)}
        />
      </Field>
    );
  }

  const numeric = kind === "number" || kind === "money";
  const long = value.length > 80;
  return (
    <Field label="Value" required htmlFor="sc-value" error={error} hint={hint}>
      {long ? (
        <Textarea id="sc-value" rows={4} value={value} aria-invalid={!!error} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <div className="relative">
          <Input
            id="sc-value"
            value={value}
            inputMode={numeric ? "decimal" : undefined}
            spellCheck={false}
            aria-invalid={!!error}
            className={currency ? "pr-14" : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
          {currency && (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
              {currency}
            </span>
          )}
        </div>
      )}
    </Field>
  );
}
