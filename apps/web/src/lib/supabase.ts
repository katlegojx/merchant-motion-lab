import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The sign-in service. The env holds the URL and the publishable key only: the
 * publishable key is safe in a browser, a secret key never is. With no config
 * the app says so and still offers the offline demo.
 */
const url = import.meta.env.VITE_SUPABASE_URL ?? "";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const supabaseConfigured = Boolean(url && key);

let cached: SupabaseClient | null = null;

/** Build the client once. The session is kept on this phone across reloads. */
export function getSupabase(): SupabaseClient {
  if (cached) return cached;
  if (!supabaseConfigured) {
    throw new Error(
      "Sign-in is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local.",
    );
  }

  cached = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: "merchant.auth.v1",
    },
  });
  return cached;
}

export const ACCOUNT_EXISTS_MESSAGE = "That email already has an account. Use Add by email to invite them.";
export const CONFIRM_EMAIL_MESSAGE = "Account made. They must confirm the email before they can sign in.";
export const SHORT_PASSWORD_MESSAGE = "Password must be at least 8 characters.";

export type CreatedAccount = {
  uid: string;
  /** True when the sign-in service made the account but waits for email confirm. */
  needsConfirmation: boolean;
  /** True when the email already belongs to an account. */
  alreadyExists: boolean;
};

/** Make a new account with a one-use client. The owner's session is not touched. */
export async function createAccountForTeam(
  email: string,
  password: string,
): Promise<CreatedAccount> {
  if (!supabaseConfigured) {
    throw new Error("Sign-in is not set up in this build.");
  }
  const tempClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      storageKey: `merchant.signup.${Date.now()}.${Math.random().toString(36).slice(2)}`,
    },
  });
  const { data, error } = await tempClient.auth.signUp({ email, password });
  if (error) {
    const code = (error as { code?: string }).code ?? "";
    const text = error.message ?? "";
    if (
      code === "user_already_exists" ||
      code === "email_exists" ||
      /already\s+(been\s+)?(registered|exists)|email.*already/i.test(text)
    ) {
      return { uid: "", needsConfirmation: false, alreadyExists: true };
    }
    if (code === "weak_password" || /password/i.test(text)) {
      throw new Error(SHORT_PASSWORD_MESSAGE);
    }
    throw error;
  }
  // With email confirmation on, the service hides existing emails: it returns
  // a user with no identities. Do not add that fake user to the shop.
  const identities = data.user?.identities;
  if (Array.isArray(identities) && identities.length === 0) {
    return { uid: "", needsConfirmation: false, alreadyExists: true };
  }
  return {
    uid: data.user?.id ?? "",
    needsConfirmation: !data.session,
    alreadyExists: false,
  };
}
