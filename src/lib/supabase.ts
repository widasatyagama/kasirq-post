import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Resolve Supabase configuration at request time, not during Next.js build.
 * Vercel's Supabase integration exposes WIDAWIDU_* variables; NEXT_PUBLIC_*
 * fallbacks support local development and existing environments.
 */
export function getSupabaseClient(): SupabaseClient {
  if (client) return client;

  const url =
    process.env.WIDAWIDU_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  const key =
    process.env.WIDAWIDU_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  if (!url || !key) {
    throw new Error(
      "Supabase configuration is missing. Set WIDAWIDU_SUPABASE_URL and WIDAWIDU_SUPABASE_ANON_KEY in the Vercel environment."
    );
  }

  client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return client;
}
