/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const envAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const hasValidUrl = Boolean(envUrl && /^https?:\/\/.+/.test(envUrl));
const hasValidKey = Boolean(envAnonKey && envAnonKey.length > 10 && !envAnonKey.includes('tu-clave'));

if (!hasValidUrl || !hasValidKey) {
  console.warn(
    'VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY ausentes o con valor placeholder en .env (usando modo offline local)'
  );
}

const supabaseUrl = hasValidUrl ? envUrl! : 'https://offline-placeholder.supabase.co';
const supabaseAnonKey = hasValidKey ? envAnonKey! : 'offline-placeholder-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});