import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { ExampleBadge, KindLabel, EngineLabel, ReplicateCount } from './Badges';
import './public.css';
import { designColumns, imageUrl, sortDesigns, useLiveFeed, type DesignKind, type PublicDesign } from './data';

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: PublicDesign[] };

const kinds: DesignKind[] = ['prompt', 'reverse'];

function Placeholder({ label }: { label?: string }) {
  const lang = useLang();
  return (
    <div
      className="stack"
      style={{
        aspectRatio: '4 / 3',
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--s2)',
        background: 'var(--bg-3)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-panel)',
        color: 'var(--text-muted)',
        textAlign: 'center',
        padding: 'var(--s3)',
      }}
    >
      <svg width={56} height={56} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M8 22 32 10l24 12v22L32 56 8 44V22Z" />
        <path d="M8 22l24 12 24-12M32 34v22" />
        <path d="M20 16l24 12" strokeDasharray="3 3" />
      </svg>
      <span className="mono" style={{ fontSize: '0.8rem' }}>{label ?? t(lang, 'public.card.noImage')}</span>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="card stack" aria-hidden="true">
      <div style={{ aspectRatio: '4 / 3', width: '100%', background: 'var(--bg-3)', borderRadius: 'var(--radius-panel)' }} />
      <div style={{ height: 22, width: '70%', background: 'var(--bg-3)', borderRadius: 'var(--radius-control)' }} />
      <div style={{ height: 16, width: '45%', background: 'var(--bg-3)', borderRadius: 'var(--radius-control)' }} />
    </div>
  );
}

function DesignCard({ design, count }: { design: PublicDesign; count: number }) {
  const lang = useLang();
  const src = imageUrl(design.image_path);
  const [broken, setBroken] = useState(false);
  const author = design.owner_id === null ? t(lang, 'common.brand') : (design.username ?? t(lang, 'common.brand'));
  return (
    <Link
      to={`/explore/${design.id}`}
      data-demo="explore-card"
      className="card stack design-card"
      style={{ color: 'inherit', textDecoration: 'none', minWidth: 0 }}
    >
      <div className="design-card-frame">
      {src && !broken ? (
        <img
          onError={() => setBroken(true)}
          src={src}
          alt={design.title}
          width={640}
          height={480}
          loading="lazy"
          style={{ width: '100%', height: 'auto', aspectRatio: '4 / 3', objectFit: 'cover', background: 'var(--bg-3)', border: '1px solid var(--line)', borderRadius: 'var(--radius-panel)' }}
        />
      ) : (
        <Placeholder label={src ? design.title : undefined} />
      )}
      </div>
      <div className="row" style={{ gap: 'var(--s2)' }}>
        {design.is_example && <ExampleBadge />}
        <span className="badge"><KindLabel kind={design.kind} /></span>
      </div>
      <h2 style={{ fontSize: '1.15rem', overflowWrap: 'anywhere' }}>{design.title}</h2>
      <div className="row between" style={{ gap: 'var(--s2)' }}>
        <span style={{ color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{t(lang, 'public.card.by', { name: author })}</span>
        <span className="mono" style={{ color: 'var(--text-muted)' }}><EngineLabel engine={design.engine} /></span>
      </div>
      <ReplicateCount count={count} />
    </Link>
  );
}

export default function Explore() {
  const lang = useLang();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const kindParam = params.get('kind');
  const kind: DesignKind | null = kindParam === 'prompt' || kindParam === 'reverse' ? kindParam : null;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { counts: live, connected } = useLiveFeed();

  useEffect(() => {
    let ignore = false;
    setLoad({ status: 'loading' });
    const request = q
      ? supabase.rpc('search_designs', { q })
      : supabase.from('public_designs').select(designColumns);
    request.then(({ data, error }) => {
      if (ignore) return;
      if (error) setLoad({ status: 'error' });
      else setLoad({ status: 'ready', rows: sortDesigns((data ?? []) as PublicDesign[]) });
    });
    return () => {
      ignore = true;
    };
  }, [q, attempt]);

  function update(next: { q?: string | null; kind?: DesignKind | null }) {
    const p = new URLSearchParams(params);
    if ('q' in next) {
      if (next.q) p.set('q', next.q);
      else p.delete('q');
    }
    if ('kind' in next) {
      if (next.kind) p.set('kind', next.kind);
      else p.delete('kind');
    }
    setParams(p);
  }

  function onSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get('q') ?? '').trim();
    update({ q: value || null });
  }

  const rows = load.status === 'ready' ? load.rows.filter((d) => !kind || d.kind === kind) : [];

  return (
    <div className="stack">
      <header className="stack" style={{ '--gap': 'var(--s2)' } as React.CSSProperties}>
        <h1>{t(lang, 'public.explore.title')}</h1>
        <p className="lede" style={{ maxWidth: '60ch', margin: 0 }}>{t(lang, 'public.explore.lead')}</p>
      </header>

      <div className="row between" style={{ alignItems: 'flex-end' }}>
        <form role="search" key={q} onSubmit={onSearch} className="row" style={{ alignItems: 'flex-end', flex: '1 1 320px', maxWidth: 560 }}>
          <div className="field" style={{ flex: '1 1 200px', minWidth: 0 }}>
            <label className="label" htmlFor="explore-q">{t(lang, 'public.explore.search.label')}</label>
            <input
              id="explore-q"
              name="q"
              type="search"
              className="input"
              data-demo="explore-search"
              defaultValue={q}
              placeholder={t(lang, 'public.explore.search.placeholder')}
            />
          </div>
          <button type="submit" className="btn primary" data-demo="explore-search-submit">
            {t(lang, 'public.explore.search.submit')}
          </button>
        </form>

        <div role="group" aria-label={t(lang, 'public.explore.filter.label')} className="seg">
          <button type="button" aria-pressed={kind === null} onClick={() => update({ kind: null })}>
            {t(lang, 'public.explore.filter.all')}
          </button>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => update({ kind: k })}>
              {t(lang, k === 'reverse' ? 'public.kind.reverse' : 'public.kind.prompt')}
            </button>
          ))}
        </div>
      </div>

      {load.status === 'loading' && (
        <div className="design-grid" aria-busy="true">
          <span role="status" className="sr-only">{t(lang, 'common.loading')}</span>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </div>
      )}

      {load.status === 'error' && (
        <div role="alert" className="stack">
          <p>{t(lang, 'public.error.load')}</p>
          <div>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
              {t(lang, 'public.error.retry')}
            </button>
          </div>
        </div>
      )}

      {load.status === 'ready' && rows.length === 0 && (
        <div className="stack" role="status">
          <p>{q ? t(lang, 'public.explore.empty', { q }) : t(lang, 'public.explore.emptyAll')}</p>
          {q && (
            <div>
              <button type="button" className="btn" onClick={() => update({ q: null })}>
                {t(lang, 'public.explore.clear')}
              </button>
            </div>
          )}
        </div>
      )}

      {load.status === 'ready' && rows.length > 0 && (
        <>
          <div className="row between">
            <p className="mono" role="status" style={{ color: 'var(--text-muted)' }}>
              {rows.length === 1 ? t(lang, 'public.explore.results.one') : t(lang, 'public.explore.results', { count: rows.length })}
            </p>
            {connected ? (
            <span className="badge pass">
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <circle cx={12} cy={12} r={3} />
                <path d="M7.5 7.5a6 6 0 0 0 0 9M16.5 7.5a6 6 0 0 1 0 9" />
              </svg>
              {t(lang, 'public.live')}
            </span>
            ) : null}
          </div>
          <div className="design-grid">
            {rows.map((d) => <DesignCard key={d.id} design={d} count={live[d.id] ?? d.replicate_count} />)}
          </div>
        </>
      )}
    </div>
  );
}
