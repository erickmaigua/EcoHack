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

export async function signInWithGoogleOAuth(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) throw error;
}

export async function getActiveUserProfile(): Promise<UserProfile | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  const authUser = sessionData.session?.user;

  if (!authUser) {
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
  return localProfile ?? null;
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
  await db.app_meta.delete('current_user_id');
  if (navigator.onLine) {
    await supabase.auth.signOut();
  }
}