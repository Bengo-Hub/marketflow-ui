import { todayISO } from "@bengo-hub/shared-ui-lib/format";

/** Saves a Blob as a file in the browser. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** "leads-2026-10-23.csv", with the business's own day: in UTC a file saved before 03:00 in Nairobi
 *  carried yesterday's date. */
export function datedFilename(prefix: string, ext: string) {
  return `${prefix}-${todayISO()}.${ext}`;
}
