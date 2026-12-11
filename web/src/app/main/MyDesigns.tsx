import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Button } from '@astryxdesign/core/Button';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import type { Tables } from '../../lib/database.types';
import { Icon } from '../shared/Icon';
import './main.css';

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

function ImageGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m21 16-5-5-8 8" />
    </svg>
  );
}

function CopyGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

function CardSkeleton({ index }: { index: number }) {
  return (
    <div className="mine-card">
      <div className="mine-skel-img">
        <Skeleton radius="none" index={index} />
      </div>
      <div className="mine-skel-body">
        <Skeleton height={20} width="70%" index={index} />
        <Skeleton height={22} width="45%" index={index} />
        <Skeleton height={36} width="50%" index={index} />
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="mine-skel" aria-hidden="true">
      <div className="mine-head">
        <div>
          <Skeleton height={40} width={220} />
          <Skeleton height={18} width={320} />
        </div>
      </div>
      <div className="mine-grid">
        {[0, 1, 2].map((i) => (
          <CardSkeleton key={i} index={i} />
        ))}
      </div>
    </div>
  );
}

function DesignCard({ design }: { design: DesignRow }) {
  const lang = useLang();
  const src = imageSrc(design.image_path);
  return (
    <article className="mine-card" data-demo="design-card" data-design-id={design.id}>
      <Link className="mine-media" to={`/explore/${design.id}`} aria-label={`${t(lang, 'app.list.view')}: ${design.title}`}>
        {src ? (
          <img src={src} alt="" loading="lazy" />
        ) : (
          <div className="mine-ph">
            <ImageGlyph />
            <span>{t(lang, 'app.list.noImage')}</span>
          </div>
        )}
      </Link>
      <div className="mine-body">
        <h3 data-demo="design-title">{design.title}</h3>
        <div className="mine-meta">
          <span className={design.is_public ? 'badge pass' : 'badge'}>
            <Icon name={design.is_public ? 'check' : 'cross'} size={14} />
            {t(lang, design.is_public ? 'app.list.public' : 'app.list.private')}
          </span>
          <span className="mine-count">
            <CopyGlyph />
            {t(lang, 'app.list.replicates', { count: design.replicate_count })}
          </span>
        </div>
        <div className="mine-actions">
          <Link className="btn ghost small" to={`/explore/${design.id}`}>{t(lang, 'app.list.view')}</Link>
          <Link className="btn ghost small" to={`/d/${design.id}/edit`} data-demo="edit-design">{t(lang, 'app.list.edit')}</Link>
        </div>
      </div>
    </article>
  );
}

export default function MyDesigns() {
  const lang = useLang();
  const { loading: sessionLoading, user, profile } = useSession();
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
  const isEmpty = !loading && !failed && groups.length === 0;

  return (
    <div className="stack" style={{ '--gap': 'var(--s6)' } as React.CSSProperties}>
      <div className="mine-head">
        <div>
          {profile && (
            <p className="mine-profile">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" width={36} height={36} />
              ) : (
                <span className="mine-avatar" aria-hidden="true">{profile.username.slice(0, 1).toUpperCase()}</span>
              )}
              <span>
                {t(lang, 'app.list.signedInAs')} <strong>@{profile.username}</strong>
              </span>
            </p>
          )}
          <h1>{t(lang, 'app.list.title')}</h1>
          <p>{t(lang, 'app.list.lead')}</p>
        </div>
        {isEmpty ? null : newButton}
      </div>
      {loading ? (
        <ListSkeleton />
      ) : failed ? (
        <div className="mine-error" role="alert">
          <p>
            <Icon name="alert" size={18} />
            {t(lang, 'app.list.failed')}
          </p>
          <Button label={t(lang, 'common.retry')} variant="secondary" onClick={reload} />
        </div>
      ) : isEmpty ? (
        <div className="mine-empty">
          <ImageGlyph />
          <p>{t(lang, 'app.list.empty')}</p>
          <div className="mine-empty-actions">
            {newButton}
            <Link to="/explore">{t(lang, 'app.list.examples')}</Link>
          </div>
        </div>
      ) : (
        groups.map(([name, designs]) => (
          <section key={name} className="mine-group" aria-label={name}>
            <div className="mine-group-head">
              <h2>{name}</h2>
              <span className="mine-pill" aria-label={t(lang, 'app.list.count', { count: designs.length })}>{designs.length}</span>
            </div>
            <div className="mine-grid">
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
