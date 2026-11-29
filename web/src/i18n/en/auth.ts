import type { Messages } from "../types.ts";

/** Sign in and registration. */
export const auth = {
  signInFailed: "Could not sign in. Try again.",
  signInLede: "Pick up where you left off and keep your progress.",
  email: "Email",
  password: "Password",
  signingIn: "Signing in…",
  newHere: "New here? <link>Create an account</link>",
  createAccountTitle: "Create an account",
  registerFailed: "Could not create the account. Try again.",
  registerLede: "Save completed lessons and bookmarks. Your progress is private to you.",
  signInInstead: "Sign in instead",
  name: "Name",
  passwordHint: "At least 10 characters. A short phrase of unrelated words works well.",
  creatingAccount: "Creating account…",
  createAccount: "Create account",
  haveAccount: "Already have an account? <link>Sign in</link>",
} as const satisfies Messages;
