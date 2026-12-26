import { createClient } from '@supabase/supabase-js';
import { env, getConfigStatus } from './env.js';
import { configurationError } from '../utils/errors.js';

let adminClient = null;
let anonClient = null;

function ensureSupabaseConfigured() {
  const status = getConfigStatus();
  if (!status.supabaseConfigured) {
    const missingSupabase = status.missing.filter((k) => k.startsWith('SUPABASE_'));
    throw configurationError(missingSupabase);
  }
}

function ensureSupabasePublicConfigured() {
  ensureSupabaseConfigured();
  const status = getConfigStatus();
  if (!status.supabasePublicKeyConfigured) {
    throw configurationError(['SUPABASE_PUBLISHABLE_KEY']);
  }
}

export function getSupabaseAdmin() {
  ensureSupabaseConfigured();
  if (!adminClient) {
    adminClient = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return adminClient;
}

export function getSupabaseAnon() {
  ensureSupabasePublicConfigured();
  if (!anonClient) {
    anonClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return anonClient;
}

export function createUserSupabaseClient(accessToken) {
  ensureSupabasePublicConfigured();
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
