// Email AND phone are required on every sign-up a person fills in (owner, 2026-12-01). These
// checks match marketflow-api's leads.CheckContact, so a form says what is wrong before it sends.

/** The HTML pattern for a phone field: digits, spaces, dashes, dots, brackets and a leading +. */
export const PHONE_PATTERN = "\\+?[0-9 ().\\-]{7,24}";

/** Shown under a phone field. */
export const PHONE_HINT = "Like 0712 345 678 or +254 712 345 678";

/**
 * A Kenyan or international phone number. A local number starting with 0 has 10 digits
 * (0712 345 678); any other has 9 to 15 digits (+254 712 345 678, +44 20 7946 0958).
 */
export function validPhone(raw: string): boolean {
  let p = raw.trim();
  if (!p) return false;
  const plus = p.startsWith("+");
  if (plus) p = p.slice(1);
  if (!/^[0-9 ().-]+$/.test(p)) return false;
  const digits = p.replace(/[^0-9]/g, "");
  if (!plus && digits.startsWith("0")) return digits.length === 10;
  return digits.length >= 9 && digits.length <= 15;
}

/** One plain address with a dotted domain. */
export function validEmail(raw: string): boolean {
  return /^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,.]+$/.test(raw.trim());
}

/** The message for a sign-up's email and phone, or null when both are fine. */
export function contactProblem(email: string, phone: string): string | null {
  const e = email.trim();
  const p = phone.trim();
  if (!e && !p) return "Enter your email address and phone number.";
  if (!e) return "Enter your email address.";
  if (!p) return "Enter your phone number.";
  if (!validEmail(e)) return "Enter a valid email address, like name@example.com.";
  if (!validPhone(p)) return "Enter a valid phone number, like 0712 345 678 or +254 712 345 678.";
  return null;
}

/** A form field as funnels define it. */
export interface ContactField {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
}

/**
 * The form's fields with email and phone always present and required: a funnel built before the
 * rule, or without one of them, still sends what the API needs. Missing ones are added after the
 * name fields, or first when there are none.
 */
export function withContactFields<T extends ContactField>(fields: T[]): T[] {
  const out = fields.map((f) =>
    f.key === "email" || f.key === "phone"
      ? { ...f, required: true, type: f.key === "email" ? "email" : "tel", ...(f.key === "phone" && !f.placeholder ? { placeholder: PHONE_HINT } : {}) }
      : f,
  );
  const add: T[] = [];
  if (!out.some((f) => f.key === "email")) add.push({ key: "email", label: "Email", type: "email", required: true } as T);
  if (!out.some((f) => f.key === "phone")) add.push({ key: "phone", label: "Phone", type: "tel", required: true, placeholder: PHONE_HINT } as T);
  if (!add.length) return out;
  let at = 0;
  out.forEach((f, i) => {
    if (f.key === "first_name" || f.key === "last_name" || f.key === "name") at = i + 1;
  });
  return [...out.slice(0, at), ...add, ...out.slice(at)];
}
