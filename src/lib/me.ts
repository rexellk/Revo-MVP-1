import { useEffect } from 'react';
import { useStore } from '../store';
import { supabase } from './supabase';

/** "Alex Thompson" -> "Alex T." */
export const shortName = (full: string) => {
  const p = full.trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0];
};

/** The signed-in person's name from their account, or null if it has none. */
export async function fetchMyName(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  const { data: p, error } = await supabase.from('profiles').select('legal_name').eq('id', data.session.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return p?.legal_name?.trim().replace(/\s+/g, ' ') || null;
}

/** Loads the name once per sign-in (and after a page reload). */
export function useLoadMyName() {
  const name = useStore((s) => s.myName);
  useEffect(() => {
    if (name) return;
    let live = true;
    fetchMyName()
      .then((n) => {
        if (live && n) useStore.setState({ myName: n });
      })
      .catch(() => {}); // the greeting falls back to "Hi there"
    return () => {
      live = false;
    };
  }, [name]);
}
