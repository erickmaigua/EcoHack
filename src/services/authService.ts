import { supabase } from './supabaseClient';
import { db, enqueueSync } from '../offline/dexieDb';
import { processSyncQueue } from '../offline/syncQueue';
import type { UserProfile } from '../types/domain';

export function calculateIsAdult(birthDateStr: string): boolean {
  const birth = new Date(`${birthDateStr}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return false;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 18;
}

export function getOAuthRedirectUrl(): string {
  const configuredSiteUrl = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  const currentOrigin = window.location.origin.replace(/\/+$/, '');

  if (currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1')) {
    return currentOrigin;
  }

  if (configuredSiteUrl && /^https?:\/\/.+/.test(configuredSiteUrl)) {
    return configuredSiteUrl.replace(/\/+$/, '');
  }

  return currentOrigin;
}

export async function signInWithGoogleOAuth(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getOAuthRedirectUrl(),
    },
  });
  if (error) throw error;
}

export async function signInWithGoogleIdToken(token: string, nonce: string): Promise<void> {
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce });
  if (error) throw error;
}

function buildDraftProfile(authUser: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): UserProfile {
  const fullName =
    (authUser.user_metadata?.full_name as string) ||
    (authUser.user_metadata?.name as string) ||
    authUser.email?.split('@')[0] ||
    'Ciudadano';

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    full_name: fullName,
    phone: null,
    birth_date: '',
    is_adult: false,
    role: 'citizen',
    brigadier_certified: false,
    created_at: new Date().toISOString(),
  };
}

export async function getActiveUserProfile(): Promise<UserProfile | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  const authUser = sessionData.session?.user;

  if (!authUser) {
    const savedIdMeta = await db.app_meta.get('current_user_id');
    if (savedIdMeta?.value) {
      const savedUser = await db.users.get(savedIdMeta.value);
      if (savedUser) return savedUser;
    }
    const cachedUsers = await db.users.toArray();
    return cachedUsers[0] ?? null;
  }

  await db.app_meta.put({ key: 'current_user_id', value: authUser.id });

  if (navigator.onLine) {
    const { data: remoteProfile } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (remoteProfile) {
      await db.users.put(remoteProfile as UserProfile);

      const { data: caps } = await supabase
        .from('brigadier_capabilities')
        .select('*')
        .eq('user_id', authUser.id);
      if (caps) {
        await db.brigadier_capabilities.bulkPut(caps);
      }

      return remoteProfile as UserProfile;
    }
  }

  const localProfile = await db.users.get(authUser.id);
  if (localProfile) return localProfile;

  const draftProfile = buildDraftProfile(authUser);
  await db.users.put(draftProfile);
  return draftProfile;
}

export async function saveOnboardingProfile(data: {
  birth_date: string;
  phone: string;
}): Promise<UserProfile> {
  const { data: sessionData } = await supabase.auth.getSession();
  const authUser = sessionData.session?.user;
  if (!authUser) throw new Error('No hay sesión activa para completar el registro.');

  const isAdult = calculateIsAdult(data.birth_date);
  const existing = await db.users.get(authUser.id);

  const profile: UserProfile = {
    id: authUser.id,
    email: authUser.email ?? existing?.email ?? '',
    full_name:
      (authUser.user_metadata?.full_name as string) ||
      (authUser.user_metadata?.name as string) ||
      existing?.full_name ||
      'Ciudadano',
    phone: data.phone.trim(),
    birth_date: data.birth_date,
    is_adult: isAdult,
    role: existing?.role ?? 'citizen',
    brigadier_certified: existing?.brigadier_certified ?? false,
    created_at: existing?.created_at ?? new Date().toISOString(),
  };

  await db.users.put(profile);
  await enqueueSync('users', 'upsert', profile.id, profile as unknown as Record<string, unknown>);
  void processSyncQueue();

  return profile;
}

export async function signOutUser(): Promise<void> {
  const savedIdMeta = await db.app_meta.get('current_user_id');
  if (savedIdMeta?.value) {
    const existing = await db.users.get(savedIdMeta.value);
    if (existing && !existing.birth_date) {
      await db.users.delete(savedIdMeta.value);
    }
  }
  await db.app_meta.delete('current_user_id');
  if (navigator.onLine) {
    await supabase.auth.signOut();
  }
}