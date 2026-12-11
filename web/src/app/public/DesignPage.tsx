import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { Loading } from '../shared/ui';
import { EngineLabel, ExampleBadge, KindLabel, ReplicateCount } from './Badges';
import { designColumns, fileColumns, imageUrl, useLiveCounts } from './data';
import type { DesignFile, PublicDesign } from './data';

type Load =
  | { state: 'loading' }
  | { state: 'notFound' }
  | { state: 'error' }
  | { state: 'loaded'; design: PublicDesign; files: DesignFile[] };

async function fileText(file: DesignFile): Promise<string> {
  if (file.content !== null) return file.content;
  if (!file.path) return '';
  const { data, error } = await supabase.storage.from('design-files').download(file.path);
  if (error || !data) throw new Error('download');
  return data.text();
}

function saveText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function markdownName(name: string): string {
  return /\.[a-z0-9]+$/i.test(name) ? name : `${name}.md`;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design';
}

async function combinedMarkdown(design: PublicDesign, files: DesignFile[], promptTitle: string): Promise<string> {
  const parts = [`# ${design.title}`];
  if (design.summary) parts.push(design.summary);
  if (design.prompt) parts.push(`## ${promptTitle}\n\n${design.prompt}`);
  for (const file of files) parts.push(`## ${file.name}\n\n${await fileText(file)}`);
  return `${parts.join('\n\n')}\n`;
}

function ImagePlaceholder({ label }: { label?: string }) {
  return (
    <svg viewBox="0 0 320 200" width="100%" style={{ display: 'block', height: 'auto' }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <rect x="1" y="1" width="318" height="198" rx="8" fill="none" stroke="var(--line-strong)" strokeDasharray="6 6" />
      <path d="M110 140l50-70 50 70z" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="205" cy="70" r="10" fill="none" stroke="var(--text-muted)" strokeWidth="2" />
    </svg>
  );
}

function DesignImage({ src, title }: { src: string; title: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <ImagePlaceholder label={title} />;
  return (
    <img
      src={src}
      alt={title}
      onError={() => setBroken(true)}
      style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '4 / 3', objectFit: 'cover' }}
    />
  );
}

function NotShared({ text }: { text: string }) {
  const lang = useLang();
  return (
    <p className="mono" style={{ color: 'var(--text-muted)', margin: 0 }}>
      <strong>{t(lang, 'public.design.notShared')}</strong>
      {' · '}
      {text}
    </p>
  );
}

function FileRow({ file }: { file: DesignFile }) {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(file.content);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const bodyId = `file-${file.id}`;

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (text !== null) return;
    setBusy(true);
    setFailed(false);
    try {
      setText(await fileText(file));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setFailed(false);
    try {
      saveText(markdownName(file.name), text ?? (await fileText(file)));
    } catch {
      setFailed(true);
    }
  }

  return (
    <li className="stack" style={{ '--gap': 'var(--s3)' } as React.CSSProperties}>
      <div className="row between">
        <span className="row" style={{ minWidth: 0 }}>
          <span className="badge">{t(lang, `public.design.file.${file.kind}` as const)}</span>
          <span className="mono" style={{ overflowWrap: 'anywhere' }}>{file.name}</span>
        </span>
        <span className="row">
          <button type="button" className="btn small" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
            {open ? t(lang, 'public.design.file.hide') : t(lang, 'public.design.file.read')}
          </button>
          <button type="button" className="btn small" data-demo="file-download" onClick={download}>
            {t(lang, 'public.design.file.download')}
          </button>
        </span>
      </div>
      <div id={bodyId} role="region" aria-label={file.name} hidden={!open}>
        {busy && <p role="status" className="mono">{t(lang, 'public.design.file.loading')}</p>}
        {text !== null && (
          <pre className="code" style={{ overflow: 'auto', maxHeight: '24rem', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{text}</pre>
        )}
      </div>
      {failed && <p role="alert" className="badge fail">{t(lang, 'public.design.file.error')}</p>}
    </li>
  );
}

export default function DesignPage() {
  const lang = useLang();
  const { id = '' } = useParams();
  const session = useSession();
  const live = useLiveCounts();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [mine, setMine] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: 'done' | 'error' | 'signIn'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let ignore = false;
    setLoad({ state: 'loading' });
    setMine(null);
    setMessage(null);
    (async () => {
      const [d, f] = await Promise.all([
        supabase.from('public_designs').select(designColumns).eq('id', id).maybeSingle(),
        supabase.from('design_files').select(fileColumns).eq('design_id', id).eq('shared', true),
      ]);
      if (ignore) return;
      if (d.error?.code === '22P02') return setLoad({ state: 'notFound' });
      if (d.error || f.error) return setLoad({ state: 'error' });
      if (!d.data) return setLoad({ state: 'notFound' });
      setLoad({ state: 'loaded', design: d.data as PublicDesign, files: (f.data ?? []) as DesignFile[] });
    })().catch(() => {
      if (!ignore) setLoad({ state: 'error' });
    });
    return () => {
      ignore = true;
    };
  }, [id, attempt]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (load.state === 'loading') return <Loading />;

  if (load.state === 'notFound' || load.state === 'error') {
    return (
      <div className="stack" role={load.state === 'error' ? 'alert' : undefined}>
        <p>{t(lang, load.state === 'error' ? 'public.design.error' : 'public.design.notFound')}</p>
        <div className="row">
          {load.state === 'error' && (
            <button type="button" className="btn" onClick={retry}>{t(lang, 'public.error.retry')}</button>
          )}
          <Link className="btn ghost" to="/explore">{t(lang, 'public.design.back')}</Link>
        </div>
      </div>
    );
  }

  const { design, files } = load;
  const image = imageUrl(design.image_path);
  const author = design.username ?? t(lang, 'common.brand');
  const count = live[design.id] ?? mine ?? design.replicate_count;
  const nextPath = `/app/login?next=${encodeURIComponent(`/app/explore/${design.id}`)}`;

  async function copyPrompt() {
    if (!design.prompt) return;
    try {
      await navigator.clipboard.writeText(design.prompt);
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  async function replicate() {
    setPending(true);
    setMessage(null);
    try {
      const { data, error } = await supabase.rpc('replicate_design', { p_design: design.id });
      if (error?.code === '42501') {
        setMessage({ kind: 'signIn', text: t(lang, 'public.replicate.signIn') });
        return;
      }
      if (error) {
        setMessage({ kind: 'error', text: t(lang, 'public.replicate.error') });
        return;
      }
      if (typeof data === 'number') setMine(data);
      const markdown = await combinedMarkdown(design, files, t(lang, 'public.design.prompt'));
      saveText(`${slug(design.title)}.md`, markdown);
      setMessage({ kind: 'done', text: t(lang, 'public.replicate.done') });
    } catch {
      setMessage({ kind: 'error', text: t(lang, 'public.replicate.offline') });
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="stack" style={{ '--gap': 'var(--s6)' } as React.CSSProperties}>
      <Link to="/explore" className="mono">← {t(lang, 'public.design.back')}</Link>

      <div className="split" style={{ alignItems: 'start' }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {image ? (
            <DesignImage src={image} title={design.title} />
          ) : (
            <div className="stack" style={{ padding: 'var(--s5)' }}>
              <ImagePlaceholder />
              <NotShared text={t(lang, 'public.design.notShared.image')} />
            </div>
          )}
        </div>

        <div className="stack">
          <div className="row">
            {design.is_example && <ExampleBadge />}
            <ReplicateCount count={count} />
          </div>
          <h1 style={{ overflowWrap: 'anywhere', fontSize: 'clamp(2rem, 1.4rem + 2.5vw, 3.2rem)' }}>{design.title}</h1>
          {design.summary && <p className="lede" style={{ margin: 0 }}>{design.summary}</p>}
          <dl className="row" style={{ gap: 'var(--s5)', margin: 0, paddingBlock: 'var(--s3)', borderBlock: '1px solid var(--line)' }}>
            <div>
              <dt className="mono" style={{ color: 'var(--text-muted)' }}>{t(lang, 'public.design.author')}</dt>
              <dd style={{ margin: 0 }}>{author}</dd>
            </div>
            <div>
              <dt className="mono" style={{ color: 'var(--text-muted)' }}>{t(lang, 'public.design.engine')}</dt>
              <dd style={{ margin: 0 }}><EngineLabel engine={design.engine} /></dd>
            </div>
            <div>
              <dt className="mono" style={{ color: 'var(--text-muted)' }}>{t(lang, 'public.design.kind')}</dt>
              <dd style={{ margin: 0 }}><KindLabel kind={design.kind} /></dd>
            </div>
          </dl>
          <div className="row">
            {session.user ? (
              <button type="button" className="btn primary" data-demo="replicate" aria-busy={pending} disabled={pending} onClick={replicate}>
                {t(lang, 'public.replicate')}
              </button>
            ) : (
              <a className="btn primary" data-demo="replicate" href={nextPath} aria-disabled={session.loading}>
                {t(lang, 'public.replicate.signIn')}
              </a>
            )}
          </div>
          <div role="status">
            {message?.kind === 'signIn' && <a className="btn small" href={nextPath}>{message.text}</a>}
            {message && message.kind !== 'signIn' && (
              <span className={message.kind === 'done' ? 'badge pass' : 'badge fail'}>{message.text}</span>
            )}
          </div>
          <p className="mono" style={{ color: 'var(--text-muted)', margin: 0 }}>{t(lang, 'public.replicate.combined')}</p>
        </div>
      </div>

      <section className="stack" style={{ '--gap': 'var(--s3)' } as React.CSSProperties}>
        <h2 style={{ fontSize: 'clamp(1.3rem, 1.1rem + 1vw, 1.7rem)' }}>{t(lang, 'public.design.prompt')}</h2>
        {design.prompt ? (
          <>
            <pre className="code" style={{ overflow: 'auto', maxHeight: '24rem', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{design.prompt}</pre>
            <div className="row">
              <button type="button" className="btn small" onClick={copyPrompt}>{t(lang, 'public.design.copy')}</button>
              <span role="status">{copied && <span className="badge pass">{t(lang, 'public.design.copied')}</span>}</span>
            </div>
          </>
        ) : (
          <NotShared text={t(lang, 'public.design.notShared.prompt')} />
        )}
      </section>

      <section className="stack" style={{ '--gap': 'var(--s3)' } as React.CSSProperties}>
        <h2 style={{ fontSize: 'clamp(1.3rem, 1.1rem + 1vw, 1.7rem)' }}>{t(lang, 'public.design.files')}</h2>
        {files.length > 0 ? (
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {files.map((file) => (
              <FileRow key={file.id} file={file} />
            ))}
          </ul>
        ) : (
          <NotShared text={t(lang, 'public.design.notShared.files')} />
        )}
      </section>
    </article>
  );
}
