import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const resetPasswordPath = "/auth/redefinir-senha";

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  console.error(
    "⚠️ Variáveis de ambiente do Supabase não configuradas!\n" +
    "Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no .env ou na Vercel."
  );
}

export const supabase = createClient<Database>(
  SUPABASE_URL || "https://placeholder.supabase.co",
  SUPABASE_PUBLISHABLE_KEY || "placeholder-key",
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: window.location.pathname !== resetPasswordPath,
    },
  }
);

// A recovery link may open while a different account is signed in on this browser.
// Only the PKCE verifier needs to cross tabs when the user opens the email.
function recoveryStorage(key: string): Storage {
  return key.endsWith("-code-verifier") ? window.localStorage : window.sessionStorage;
}

let recoveryClient: typeof supabase;
export function getRecoveryAuth() {
  recoveryClient ??= createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      flowType: "pkce",
      storageKey: "mg-embalagens-password-recovery",
      storage: {
        getItem: key => recoveryStorage(key).getItem(key),
        setItem: (key, value) => recoveryStorage(key).setItem(key, value),
        removeItem: key => recoveryStorage(key).removeItem(key),
      },
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return recoveryClient.auth;
}
