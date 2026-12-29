/** The line above the Sales Rep's ready message in a follow-up task's notes (marketflow-api
 *  internal/worker/crm_followup_message.go messageHeading). */
const HEADING = "Message to send:";

/** A task's notes, and the ready message under them when there is one. */
export function splitTaskNotes(description?: string | null): { notes: string; message: string } {
  const text = description ?? "";
  const at = text.startsWith(HEADING) ? 0 : text.indexOf(`\n${HEADING}`);
  if (at < 0) return { notes: text.trim(), message: "" };
  return { notes: text.slice(0, at).trim(), message: text.slice(text.indexOf(HEADING, at) + HEADING.length).trim() };
}
