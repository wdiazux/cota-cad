import { supabase } from './supabase';
import type { ApiResult } from './contracts';

export async function api<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const { data: { session } } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (session) headers.set('Authorization', `Bearer ${session.access_token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(`/api${path}`, { ...init, headers });
    const body = (await res.json().catch(() => null)) as ApiResult<T> | null;
    if (!res.ok) return { data: null, error: body?.error ?? `HTTP ${res.status}` };
    return body ?? { data: null, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : 'network' };
  }
}
