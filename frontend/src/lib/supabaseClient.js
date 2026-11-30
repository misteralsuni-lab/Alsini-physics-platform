import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const isLocalDevOrigin = (url) =>
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase configuration is incomplete. Check frontend environment variables.');
} else if (!supabaseUrl.startsWith('https://') && !isLocalDevOrigin(supabaseUrl)) {
  console.warn('Supabase URL must use HTTPS in non-local environments.');
}

// TODO(security): EDUVLE currently runs as a static Vite SPA on Vercel without an SSR
// Backend-for-Frontend (BFF), so @supabase/supabase-js persists the PKCE session in
// browser storage. Pair with strict CSP (no unsafe-inline scripts) and short-lived
// Supabase JWTs; migrate session cookies to HttpOnly, Secure, SameSite=Lax (__Host-)
// cookies if an SSR/BFF layer is introduced in front of the SPA.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});
