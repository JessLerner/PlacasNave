import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getBrowserSupabaseClient(
  url?: string | null,
  anonKey?: string | null
): SupabaseClient | null {
  const finalUrl = url || import.meta.env.VITE_SUPABASE_URL || null;
  const finalKey = anonKey || import.meta.env.VITE_SUPABASE_ANON_KEY || null;
  if (!finalUrl || !finalKey) return null;

  const cacheId = `${finalUrl}::${finalKey}`;
  if (cachedClient && cachedKey === cacheId) {
    return cachedClient;
  }

  cachedClient = createClient(finalUrl, finalKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  cachedKey = cacheId;
  return cachedClient;
}
