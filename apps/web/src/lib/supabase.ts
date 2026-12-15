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

/** Make a new account with a one-use client. The owner's session is not touched. */
export async function createAccountForTeam(email: string, password: string) {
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
  try {
    const { data, error } = await tempClient.auth.signUp({ email, password });
    if (error) throw error;
    return data;
  } finally {
    try {
      await tempClient.auth.signOut();
    } catch {}
  }
}
