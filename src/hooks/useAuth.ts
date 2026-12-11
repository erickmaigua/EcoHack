import { useEffect, useState, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../offline/dexieDb';
import { supabase } from '../services/supabaseClient';
import {
  getActiveUserProfile,
  signInWithGoogleOAuth,
  signInWithGoogleIdToken,
  saveOnboardingProfile,
  signOutUser,
} from '../services/authService';
import type { UserProfile, BrigadierCapability } from '../types/domain';

export function useAuth() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;

    const syncProfile = () => {
      getActiveUserProfile()
        .then((profile) => {
          if (mounted) {
            setUserId(profile?.id ?? null);
            setLoading(false);
          }
        })
        .catch(() => {
          if (mounted) setLoading(false);
        });
    };

    syncProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setUserId(null);
        setLoading(false);
        return;
      }
      syncProfile();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const user = useLiveQuery(
    async (): Promise<UserProfile | null> =>
      userId ? (await db.users.get(userId)) ?? null : null,
    [userId],
    null
  );

  const capabilities = useLiveQuery(
    async (): Promise<BrigadierCapability[]> =>
      userId ? db.brigadier_capabilities.where('user_id').equals(userId).toArray() : [],
    [userId],
    [] as BrigadierCapability[]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithGoogleOAuth();
  }, []);

  const signInWithGoogleToken = useCallback(async (token: string, nonce: string) => {
    await signInWithGoogleIdToken(token, nonce);
  }, []);

  const completeOnboarding = useCallback(
    async (data: { birth_date: string; phone: string }) => {
      const profile = await saveOnboardingProfile(data);
      setUserId(profile.id);
    },
    []
  );

  const signOut = useCallback(async () => {
    await signOutUser();
    setUserId(null);
  }, []);

  return {
    user,
    capabilities,
    loading,
    signInWithGoogle,
    signInWithGoogleToken,
    completeOnboarding,
    signOut,
  };
}