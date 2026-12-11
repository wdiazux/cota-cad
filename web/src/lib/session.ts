import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile } from './contracts';

interface SessionState {
  loading: boolean;
  user: User | null;
  profile: Profile | null;
}

async function loadProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  return (data as Profile | null) ?? null;
}

export function useSession() {
  const [state, setState] = useState<SessionState>({ loading: true, user: null, profile: null });

  const apply = useCallback(async (user: User | null) => {
    const profile = user ? await loadProfile(user.id) : null;
    setState({ loading: false, user, profile });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => apply(session?.user ?? null), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [apply]);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    await apply(data.user);
  }, [apply]);

  return { ...state, refresh };
}
