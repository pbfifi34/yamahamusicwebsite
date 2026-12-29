import { SUPABASE_KEY, SUPABASE_URL } from './config.js';

let client = null;

export function isConfigured() {
  return Boolean(
    SUPABASE_URL &&
      !SUPABASE_URL.includes('YOUR-PROJECT') &&
      SUPABASE_KEY &&
      !SUPABASE_KEY.includes('YOUR-PUBLISHABLE-KEY') &&
      window.supabase
  );
}

export function getClient() {
  if (!isConfigured()) {
    throw new Error(
      'Supabase is not configured. Add the project URL and publishable key to js/config.js.'
    );
  }

  if (!client) {
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    });
  }

  return client;
}