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
 * Live replicate counts from the `replications-feed` channel, by design id.
 * `connected` is true only while the channel is joined; when it is refused the counts stay those of the query.
 */
export function useLiveFeed(): { counts: Record<string, number>; connected: boolean } {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let stopped = false;
    supabase.realtime.setAuth().finally(() => {
      if (stopped) return;
      channel = supabase
        .channel('replications-feed', { config: { private: true } })
        .on('broadcast', { event: 'replicated' }, ({ payload }) => {
          const { design_id, replicate_count } = payload as { design_id: string; replicate_count: number };
          setCounts((c) => ({ ...c, [design_id]: replicate_count }));
        })
        .subscribe((status) => setConnected(status === 'SUBSCRIBED'));
    });
    return () => {
      stopped = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);
  return { counts, connected };
}

export function useLiveCounts(): Record<string, number> {
  return useLiveFeed().counts;
}
