import type { Metadata } from "next";
import { StartSignIn } from "./start-sign-in";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

/** /sign-in (and /login, /signup, which redirect here): starts the SSO sign-in or sign-up at once. */
export default function SignInPage() {
  return <StartSignIn />;
}
