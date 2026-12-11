import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export type DesignKind = 'prompt' | 'reverse';
export type Engine = 'freecad' | 'solidcraft' | 'openscad';

export interface PublicDesign {
  id: string;
  owner_id: string | null;
  username: string | null;
  avatar_url: string | null;
  title: string;
  summary: string | null;
  prompt: string | null;
  engine: Engine;
  kind: DesignKind;
  image_path: string | null;
  is_example: boolean;
  replicate_count: number;
  created_at: string;
}

export interface DesignFile {
  id: string;
  design_id: string;
  kind: 'skill' | 'agent' | 'model';
  name: string;
  path: string | null;
  size_bytes: number | null;
  content: string | null;
}

export const designColumns =
  'id,owner_id,username,avatar_url,title,summary,prompt,engine,kind,image_path,is_example,replicate_count,created_at';

export const fileColumns = 'id,design_id,kind,name,path,size_bytes,content';

export function imageUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('/')) return path;
  return supabase.storage.from('design-images').getPublicUrl(path).data.publicUrl;
}

/** Examples first, then newest. */
export function sortDesigns(rows: PublicDesign[]): PublicDesign[] {
  return [...rows].sort(
    (a, b) => Number(b.is_example) - Number(a.is_example) || b.created_at.localeCompare(a.created_at),
  );
}

/**
 * Live replicate counts, by design id. The public topic `replications-public` only says which design changed;
 * the count is read again from `public_designs`, since anyone can send on a public topic.
 * `connected` is true only while the channel is joined; otherwise the counts stay those of the page's query.
 */
export function useLiveFeed(): { counts: Record<string, number>; connected: boolean } {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let stopped = false;
    const channel = supabase
      .channel('replications-public')
      .on('broadcast', { event: 'replicated' }, async ({ payload }) => {
        const id = (payload as { design_id?: unknown }).design_id;
        if (typeof id !== 'string') return;
        const { data } = await supabase.from('public_designs').select('id,replicate_count').eq('id', id).maybeSingle();
        if (stopped || !data?.id) return;
        setCounts((c) => ({ ...c, [id]: data.replicate_count ?? 0 }));
      })
      .subscribe((status) => setConnected(status === 'SUBSCRIBED'));
    return () => {
      stopped = true;
      supabase.removeChannel(channel);
    };
  }, []);
  return { counts, connected };
}

export function useLiveCounts(): Record<string, number> {
  return useLiveFeed().counts;
}
