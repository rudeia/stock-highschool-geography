import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const guestTeacherRoute = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('view') === 'guest';

const displayRoute = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'display';
export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, guestTeacherRoute ? {
    auth: {
      storageKey: `market-class-guest:${new URL(supabaseUrl).host}`,
      detectSessionInUrl: false,
    },
  } : displayRoute ? {
    auth: {
      storageKey: 'market-class-display',
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  } : undefined)
  : {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
      },
    };
