import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

const looksLikePlaceholder = (val) =>
  !val ||
  /^your[-_]/i.test(val) ||
  /your-project-id/i.test(val) ||
  /^changeme/i.test(val);

export const isSupabaseClientConfigured =
  !looksLikePlaceholder(supabaseUrl) && !looksLikePlaceholder(supabasePublishableKey);

export const supabase = isSupabaseClientConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
