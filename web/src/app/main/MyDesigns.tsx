import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import type { Tables } from '../../lib/database.types';
import { Icon } from '../shared/Icon';
import { Failed } from '../shared/ui';

type DesignRow = Pick<
  Tables<'designs'>,
  'id' | 'title' | 'project_id' | 'image_path' | 'is_public' | 'replicate_count' | 'created_at'
>;
type ProjectRow = Pick<Tables<'projects'>, 'id' | 'name'>;

interface Data {
  designs: DesignRow[];
  projects: ProjectRow[];
}

function imageSrc(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('/')) return path;
  return supabase.storage.from('design-images').getPublicUrl(path).data.publicUrl;
}

function useMyDesigns(userId: string | undefined) {
  const [state, setState] = useState<{ loading: boolean; failed: boolean; data: Data }>({
    loading: true,
    failed: false,
    data: { designs: [], projects: [] },
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let ignore = false;
    setState((s) => ({ ...s, loading: true, failed: false }));
    Promise.all([
      supabase
        .from('designs')
        .select('id,title,project_id,image_path,is_public,replicate_count,created_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false }),
      supabase.from('projects').select('id,name'),
    ]).then(([designs, projects]) => {
      if (ignore) return;
      if (designs.error || projects.error) {
        setState((s) => ({ ...s, loading: false, failed: true }));
        return;
      }
      setState({ loading: false, failed: false, data: { designs: designs.data ?? [], projects: projects.data ?? [] } });
    });
    return () => {
      ignore = true;
    };
  }, [userId, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

function ListSkeleton() {
  return (
    <div className="grid-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height={260} index={i} />
      ))}
    </div>
  );
}

function DesignCard({ design }: { design: DesignRow }) {
  const lang = useLang();
  const src = imageSrc(design.image_path);
  return (
    <article className="card stack" style={{ '--gap': 'var(--s3)' } as React.CSSProperties} data-demo="design-card" data-design-id={design.id}>
      {src ? (
        <img className="cover" src={src} alt="" loading="lazy" />
      ) : (
        <div className="cover mono" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
          {t(lang, 'app.list.noImage')}
        </div>
      )}
      <h3 data-demo="design-title" style={{ overflowWrap: 'anywhere' }}>{design.title}</h3>
      <div className="row">
        <span className={design.is_public ? 'badge pass' : 'badge'}>
          <Icon name={design.is_public ? 'check' : 'cross'} size={14} />
          {t(lang, design.is_public ? 'app.list.public' : 'app.list.private')}
        </span>
        <span className="hint mono">{t(lang, 'app.list.replicates', { count: design.replicate_count })}</span>
      </div>
      <div className="row">
        <Link className="btn small" to={`/explore/${design.id}`}>{t(lang, 'app.list.view')}</Link>
        <Link className="btn small" to={`/d/${design.id}/edit`} data-demo="edit-design">{t(lang, 'app.list.edit')}</Link>
      </div>
    </article>
  );
}

export default function MyDesigns() {
  const lang = useLang();
  const { loading: sessionLoading, user } = useSession();
  const { loading, failed, data, reload } = useMyDesigns(user?.id);

  const groups = useMemo(() => {
    const names = new Map(data.projects.map((p) => [p.id, p.name]));
    const byName = new Map<string, DesignRow[]>();
    const none = t(lang, 'app.list.noProject');
    for (const d of data.designs) {
      const name = (d.project_id && names.get(d.project_id)) || none;
      byName.set(name, [...(byName.get(name) ?? []), d]);
    }
    return [...byName.entries()];
  }, [data, lang]);

  if (sessionLoading) return <ListSkeleton />;
  if (!user) return <Navigate to="/login?next=%2Fapp%2F" replace />;

  const newButton = (
    <Link className="btn primary" to="/new" data-demo="new-design">
      <Icon name="plus" size={18} />
      {t(lang, 'app.list.new')}
    </Link>
  );

  return (
    <div className="stack" style={{ '--gap': 'var(--s6)' } as React.CSSProperties}>
      <div className="row between">
        <h1 style={{ fontSize: 'var(--text-h2)' }}>{t(lang, 'app.list.title')}</h1>
        {!loading && !failed && groups.length === 0 ? null : newButton}
      </div>
      {loading ? (
        <ListSkeleton />
      ) : failed ? (
        <div className="stack">
          <p>{t(lang, 'app.list.failed')}</p>
          <Failed onRetry={reload} />
        </div>
      ) : groups.length === 0 ? (
        <div className="card stack">
          <p>{t(lang, 'app.list.empty')}</p>
          <div className="row">
            {newButton}
            <Link to="/explore">{t(lang, 'app.list.examples')}</Link>
          </div>
        </div>
      ) : (
        groups.map(([name, designs]) => (
          <section key={name} className="stack" aria-label={name}>
            <h2 style={{ fontSize: 'var(--text-h3)' }}>{name}</h2>
            <div className="grid-3">
              {designs.map((d) => (
                <DesignCard key={d.id} design={d} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
