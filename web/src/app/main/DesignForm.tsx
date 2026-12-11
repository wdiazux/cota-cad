import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { FileInput } from '@astryxdesign/core/FileInput';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Switch } from '@astryxdesign/core/Switch';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useToast } from '@astryxdesign/core/Toast';
import { t, type Key, type Lang } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import type { Tables } from '../../lib/database.types';
import { Icon } from '../shared/Icon';
import { designKinds, engineLabels, engines } from './types';

type ProjectRow = Pick<Tables<'projects'>, 'id' | 'name'>;
type DesignInit = Pick<
  Tables<'designs'>,
  'id' | 'project_id' | 'title' | 'summary' | 'prompt' | 'engine' | 'kind' | 'image_path' | 'share_prompt' | 'share_image' | 'is_public'
>;
type FileRow = Pick<Tables<'design_files'>, 'id' | 'kind' | 'name' | 'path' | 'shared'>;

const designColumns =
  'id,project_id,title,summary,prompt,engine,kind,image_path,share_prompt,share_image,is_public';

const imageTypes: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const imageMax = 5 * 1024 * 1024;
const fileMax = 1024 * 1024;
const fileExtensions = ['.md', '.markdown', '.txt'];

interface FileItem {
  key: string;
  kind: string;
  name: string;
  shared: boolean;
  id: string | null;
  path: string | null;
  wasShared: boolean;
  file: File | null;
}

interface Values {
  project: string;
  title: string;
  summary: string;
  prompt: string;
  kind: string;
  engine: string;
  sharePrompt: boolean;
  shareImage: boolean;
  isPublic: boolean;
}

interface Loaded {
  projects: ProjectRow[];
  design: DesignInit | null;
  files: FileRow[];
}

class SaveError extends Error {
  key: Key;
  constructor(key: Key) {
    super(key);
    this.key = key;
  }
}

function errorKey(e: { message?: string; code?: string; status?: number | string; statusCode?: number | string }): Key {
  if (e.code === '42501' || String(e.statusCode ?? e.status) === '403') return 'app.form.notAllowed';
  if (/fetch|network/i.test(e.message ?? '')) return 'app.form.offline';
  return 'app.form.saveFailed';
}

function fail(e: { message?: string; code?: string; status?: number | string; statusCode?: number | string } | null): void {
  if (e) throw new SaveError(errorKey(e));
}

function failureKey(e: unknown): Key {
  if (e instanceof SaveError) return e.key;
  if (e instanceof TypeError) return 'app.form.offline';
  return 'app.form.saveFailed';
}

function hasTextExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return fileExtensions.some((ext) => lower.endsWith(ext));
}

function imageUrl(path: string): string {
  if (path.startsWith('/')) return path;
  return supabase.storage.from('design-images').getPublicUrl(path).data.publicUrl;
}

function useFormData(userId: string, designId: string | undefined) {
  const [state, setState] = useState<{ status: 'loading' | 'error' | 'notfound' | 'ready'; data: Loaded | null }>({
    status: 'loading',
    data: null,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    setState({ status: 'loading', data: null });
    (async () => {
      const projectsQuery = supabase.from('projects').select('id,name').order('name');
      if (!designId) {
        const { data, error } = await projectsQuery;
        if (ignore) return;
        if (error) setState({ status: 'error', data: null });
        else setState({ status: 'ready', data: { projects: (data ?? []) as ProjectRow[], design: null, files: [] } });
        return;
      }
      const [projects, design, files] = await Promise.all([
        projectsQuery,
        supabase.from('designs').select(designColumns).eq('id', designId).eq('owner_id', userId).maybeSingle(),
        supabase.from('design_files').select('id,kind,name,path,shared').eq('design_id', designId).order('created_at'),
      ]);
      if (ignore) return;
      if (projects.error || design.error || files.error) setState({ status: 'error', data: null });
      else if (!design.data) setState({ status: 'notfound', data: null });
      else
        setState({
          status: 'ready',
          data: {
            projects: (projects.data ?? []) as ProjectRow[],
            design: design.data as DesignInit,
            files: (files.data ?? []) as FileRow[],
          },
        });
    })();
    return () => {
      ignore = true;
    };
  }, [userId, designId, attempt]);

  return { ...state, reload: () => setAttempt((n) => n + 1) };
}

function useObjectUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);
  return url;
}

const styles = `
.df-head { display: flex; flex-direction: column; gap: var(--s2); margin-bottom: var(--s5); }
.df-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s5); align-items: start; }
.df-main { display: flex; flex-direction: column; gap: var(--s5); min-width: 0; }
.df-side { display: flex; flex-direction: column; gap: var(--s4); min-width: 0; }
.df-section h2 { font: 600 0.78rem/1.2 var(--font-mono); letter-spacing: 0.12em; text-transform: uppercase; color: var(--cta); }
.df-preview { aspect-ratio: 4 / 3; width: 100%; border: 1px solid var(--line); border-radius: var(--radius-panel); background: var(--bg-3); overflow: hidden; display: grid; place-items: center; }
.df-preview img { width: 100%; height: 100%; object-fit: cover; display: block; }
.df-preview.empty { border-style: dashed; border-color: var(--line-strong); padding: var(--s4); text-align: center; }
.df-preview-inline { display: block; }
.df-preview-side { display: none; }
.df-chips { display: flex; flex-wrap: wrap; gap: var(--s2); }
.df-chip { min-height: 32px; padding: 0 var(--s3); border-radius: 999px; border: 1px solid var(--line-strong); background: transparent; color: var(--text-muted); font: 500 0.82rem/1 var(--font-body); cursor: pointer; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.df-chip:hover { color: var(--text); border-color: var(--text-muted); }
.df-chip[aria-pressed='true'] { color: var(--accent-text); border-color: var(--accent); background: var(--accent-tint); }
.df-chip:focus-visible, .df-danger-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.df-share-list { display: flex; flex-direction: column; }
.df-share-row { padding: var(--s3) 0; border-bottom: 1px solid var(--line); min-width: 0; overflow-wrap: anywhere; }
.df-share-row:first-child { padding-top: 0; }
.df-file { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--s2) var(--s3); align-items: start; }
.df-file-meta { display: flex; align-items: center; gap: var(--s2); font: 0.78rem/1.4 var(--font-mono); color: var(--text-muted); }
.df-public { padding-top: var(--s3); }
.df-save { width: 100%; }
.df-danger { margin-top: var(--s6); padding-top: var(--s4); border-top: 1px solid var(--line); display: flex; justify-content: flex-start; }
.df-failed { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s3); }
@media (min-width: 1024px) {
  .df-grid { grid-template-columns: minmax(0, 1fr) 380px; gap: var(--s6); }
  .df-side { position: sticky; top: calc(var(--s8) + var(--s3)); }
  .df-preview-inline { display: none; }
  .df-preview-side { display: block; }
}
`;

function FormFailed({ lang, onRetry }: { lang: Lang; onRetry: () => void }) {
  return (
    <div role="alert" className="df-failed">
      <span className="badge fail">
        <Icon name="alert" size={16} />
        {t(lang, 'common.failed')}
      </span>
      <Button size="sm" label={t(lang, 'common.retry')} onClick={onRetry} />
    </div>
  );
}

function Preview({ src, alt, empty, className }: { src: string | null; alt: string; empty: string; className: string }) {
  return (
    <div className={className}>
      {src ? (
        <div className="df-preview">
          <img src={src} alt={alt} />
        </div>
      ) : (
        <div className="df-preview empty">
          <p className="hint">{empty}</p>
        </div>
      )}
    </div>
  );
}

function FormSkeleton() {
  return (
    <div aria-hidden="true">
      <style>{styles}</style>
      <div className="df-head">
        <Skeleton width={240} height={40} />
      </div>
      <div className="df-grid">
        <div className="df-main">
          <div className="card stack">
            <Skeleton width={80} height={14} />
            <Skeleton width="100%" height={56} />
            <Skeleton width="100%" height={56} />
            <Skeleton width="100%" height={88} />
            <Skeleton width="60%" height={40} />
          </div>
          <div className="card stack">
            <Skeleton width={120} height={14} />
            <Skeleton width="100%" height={140} />
            <Skeleton width="100%" height={72} />
          </div>
        </div>
        <div className="df-side">
          <Skeleton width="100%" height={260} />
          <div className="card stack">
            <Skeleton width={110} height={14} />
            <Skeleton width="100%" height={44} />
            <Skeleton width="100%" height={44} />
          </div>
          <Skeleton width="100%" height={48} />
        </div>
      </div>
    </div>
  );
}

export default function DesignForm() {
  const { id } = useParams();
  const lang = useLang();
  const location = useLocation();
  const { loading, user } = useSession();

  if (loading) return <FormSkeleton />;
  if (!user) return <Navigate replace to={`/login?next=${encodeURIComponent('/app' + location.pathname)}`} />;
  return <Loader key={id ?? 'new'} userId={user.id} designId={id} lang={lang} />;
}

function Loader({ userId, designId, lang }: { userId: string; designId: string | undefined; lang: Lang }) {
  const { status, data, reload } = useFormData(userId, designId);

  if (status === 'loading') return <FormSkeleton />;
  if (status === 'error') {
    return (
      <>
        <style>{styles}</style>
        <FormFailed lang={lang} onRetry={reload} />
      </>
    );
  }
  if (status === 'notfound' || !data) {
    return (
      <div role="alert" className="stack">
        <h1>{t(lang, 'app.form.editTitle')}</h1>
        <span className="badge fail" style={{ alignSelf: 'flex-start' }}>
          <Icon name="alert" size={16} />
          {t(lang, 'app.form.notFound')}
        </span>
      </div>
    );
  }
  return <Editor userId={userId} lang={lang} loaded={data} />;
}

function Editor({ userId, lang, loaded }: { userId: string; lang: Lang; loaded: Loaded }) {
  const navigate = useNavigate();
  const toast = useToast();
  const initial = loaded.design;

  const [projects, setProjects] = useState(loaded.projects);
  const [values, setValues] = useState<Values>(() => ({
    project: loaded.projects.find((p) => p.id === initial?.project_id)?.name ?? '',
    title: initial?.title ?? '',
    summary: initial?.summary ?? '',
    prompt: initial?.prompt ?? '',
    kind: initial?.kind ?? 'prompt',
    engine: initial?.engine ?? 'freecad',
    sharePrompt: initial?.share_prompt ?? false,
    shareImage: initial?.share_image ?? false,
    isPublic: initial?.is_public ?? false,
  }));
  const [items, setItems] = useState<FileItem[]>(() =>
    loaded.files.map((f) => ({
      key: f.id,
      kind: f.kind,
      name: f.name,
      shared: f.shared,
      id: f.id,
      path: f.path,
      wasShared: f.shared,
      file: null,
    })),
  );
  const [removed, setRemoved] = useState<FileItem[]>([]);
  const [imagePath, setImagePath] = useState(initial?.image_path ?? null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'title' | 'image' | 'skill' | 'agent', string>>>({});
  const [formError, setFormError] = useState<Key | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const sending = useRef(false);
  const createdId = useRef<string | null>(null);
  const preview = useObjectUrl(imageFile);

  const designId = createdId.current ?? initial?.id ?? null;
  const shownImage = preview ?? (imagePath ? imageUrl(imagePath) : null);

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function pickImage(picked: File | File[] | null) {
    const file = Array.isArray(picked) ? (picked[0] ?? null) : picked;
    if (!file) {
      setImageFile(null);
      setFieldErrors((e) => ({ ...e, image: undefined }));
      return;
    }
    if (!(file.type in imageTypes)) {
      setFieldErrors((e) => ({ ...e, image: t(lang, 'app.form.wrongType', { name: file.name }) }));
      return;
    }
    if (file.size > imageMax) {
      setFieldErrors((e) => ({ ...e, image: t(lang, 'app.form.tooBig', { name: file.name }) }));
      return;
    }
    setFieldErrors((e) => ({ ...e, image: undefined }));
    setImageFile(file);
  }

  function pickFiles(kind: 'skill' | 'agent', picked: File | File[] | null) {
    const list = Array.isArray(picked) ? picked : picked ? [picked] : [];
    const accepted: FileItem[] = [];
    let problem: string | undefined;
    for (const file of list) {
      if (!hasTextExtension(file.name)) problem = t(lang, 'app.form.wrongType', { name: file.name });
      else if (file.size > fileMax) problem = t(lang, 'app.form.tooBig', { name: file.name });
      else
        accepted.push({
          key: crypto.randomUUID(),
          kind,
          name: file.name,
          shared: false,
          id: null,
          path: null,
          wasShared: false,
          file,
        });
    }
    setFieldErrors((e) => ({ ...e, [kind]: problem }));
    if (accepted.length) setItems((current) => [...current, ...accepted]);
  }

  function setItemShared(key: string, shared: boolean) {
    setItems((current) => current.map((i) => (i.key === key ? { ...i, shared } : i)));
  }

  function removeItem(item: FileItem) {
    setItems((current) => current.filter((i) => i.key !== item.key));
    if (item.id) setRemoved((current) => [...current, item]);
  }

  async function resolveProject(): Promise<string | null> {
    const name = values.project.trim();
    if (!name) return null;
    const found = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (found) return found.id;
    const { data, error } = await supabase.from('projects').insert({ name }).select('id,name').single();
    fail(error);
    const row = data as ProjectRow;
    setProjects((current) => [...current, row]);
    return row.id;
  }

  async function uploadImage(file: File): Promise<string> {
    const path = `${userId}/${crypto.randomUUID()}.${imageTypes[file.type]}`;
    const { error } = await supabase.storage.from('design-images').upload(path, file, { contentType: file.type });
    fail(error);
    return path;
  }

  async function saveFiles(id: string) {
    for (const item of removed) {
      const { error } = await supabase.from('design_files').delete().eq('id', item.id as string);
      fail(error);
      if (item.path) await supabase.storage.from('design-files').remove([item.path]);
      setRemoved((current) => current.filter((r) => r.key !== item.key));
    }
    for (const item of items) {
      if (item.file) {
        const path = `${userId}/${id}/${crypto.randomUUID()}-${item.file.name}`;
        const { error: uploadError } = await supabase.storage
          .from('design-files')
          .upload(path, item.file, { upsert: true, contentType: 'text/plain' });
        fail(uploadError);
        const content = item.kind !== 'model' && item.file.size <= 20000 ? await item.file.text() : null;
        const { data, error } = await supabase
          .from('design_files')
          .insert({ design_id: id, kind: item.kind, name: item.name, path, size_bytes: item.file.size, shared: item.shared, content })
          .select('id')
          .single();
        if (error || !data) {
          await supabase.storage.from('design-files').remove([path]);
          fail(error ?? { message: '' });
        }
        const rowId = (data as { id: string }).id;
        setItems((current) =>
          current.map((i) => (i.key === item.key ? { ...i, id: rowId, path, wasShared: item.shared, file: null } : i)),
        );
      } else if (item.id && item.shared !== item.wasShared) {
        const { data, error } = await supabase.from('design_files').update({ shared: item.shared }).eq('id', item.id).select('id');
        fail(error);
        if (!data?.length) throw new SaveError('app.form.notAllowed');
        setItems((current) => current.map((i) => (i.key === item.key ? { ...i, wasShared: item.shared } : i)));
      }
    }
  }

  async function persist(title: string): Promise<string> {
    const projectId = await resolveProject();
    const newImage = imageFile ? await uploadImage(imageFile) : null;
    const fields = {
      project_id: projectId,
      title,
      summary: values.summary.trim(),
      prompt: values.prompt.trim() || null,
      engine: values.engine,
      kind: values.kind,
      share_prompt: values.sharePrompt,
      share_image: values.shareImage,
      is_public: values.isPublic,
    };
    const discardImage = () => (newImage ? supabase.storage.from('design-images').remove([newImage]) : Promise.resolve());

    let id = designId;
    if (id) {
      const { data, error } = await supabase
        .from('designs')
        .update(newImage ? { ...fields, image_path: newImage } : fields)
        .eq('id', id)
        .select('id');
      if (error || !data?.length) {
        await discardImage();
        throw new SaveError(error ? errorKey(error) : 'app.form.notAllowed');
      }
    } else {
      const { data, error } = await supabase
        .from('designs')
        .insert({ ...fields, image_path: newImage })
        .select('id')
        .single();
      if (error || !data) {
        await discardImage();
        throw new SaveError(error ? errorKey(error) : 'app.form.saveFailed');
      }
      id = (data as { id: string }).id;
      createdId.current = id;
    }

    if (newImage) {
      if (imagePath && !imagePath.startsWith('/')) await supabase.storage.from('design-images').remove([imagePath]);
      setImagePath(newImage);
      setImageFile(null);
    }
    await saveFiles(id);
    return id;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;
    const title = values.title.trim();
    if (!title) {
      setFieldErrors((errs) => ({ ...errs, title: t(lang, 'app.form.required') }));
      return;
    }
    sending.current = true;
    setSaving(true);
    setFormError(null);
    setFieldErrors((errs) => ({ ...errs, title: undefined }));
    try {
      const id = await persist(title);
      toast({ body: t(lang, 'app.form.saved') });
      navigate(`/explore/${id}`);
    } catch (err) {
      setFormError(failureKey(err));
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  async function remove() {
    if (!designId) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.from('designs').delete().eq('id', designId).select('id');
      fail(error);
      if (!data?.length) throw new SaveError('app.form.notAllowed');
      const paths = items.flatMap((i) => (i.path ? [i.path] : []));
      if (paths.length) await supabase.storage.from('design-files').remove(paths);
      if (imagePath && !imagePath.startsWith('/')) await supabase.storage.from('design-images').remove([imagePath]);
      toast({ body: t(lang, 'app.form.deleted') });
      navigate('/');
    } catch (err) {
      setConfirmOpen(false);
      setFormError(failureKey(err));
    } finally {
      setDeleting(false);
    }
  }

  const projectNames = projects.map((p) => p.name);
  const typedProject = values.project.trim().toLowerCase();
  const previewEmpty = t(lang, 'app.form.previewEmpty');
  const imageAlt = t(lang, 'app.form.image');

  return (
    <form noValidate onSubmit={submit}>
      <style>{styles}</style>
      <div className="df-head">
        <h1>{t(lang, designId ? 'app.form.editTitle' : 'app.form.newTitle')}</h1>
      </div>

      <div className="df-grid">
        <div className="df-main">
          <section className="df-section card stack" aria-labelledby="df-design">
            <h2 id="df-design">{t(lang, 'app.form.sectionDesign')}</h2>

            <div className="stack" style={{ ['--gap' as string]: 'var(--s2)' }}>
              <div data-demo="field-project">
                <TextInput
                  label={t(lang, 'app.form.project')}
                  description={t(lang, 'app.form.projectHelp')}
                  value={values.project}
                  onChange={(v) => set('project', v.slice(0, 120))}
                  isOptional
                />
              </div>
              {projectNames.length > 0 && (
                <div className="df-chips">
                  {projectNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className="df-chip"
                      aria-pressed={name.toLowerCase() === typedProject}
                      onClick={() => set('project', name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div data-demo="field-title">
              <TextInput
                label={t(lang, 'app.form.title')}
                value={values.title}
                onChange={(v) => set('title', v.slice(0, 160))}
                isRequired
                status={fieldErrors.title ? { type: 'error', message: fieldErrors.title } : undefined}
              />
            </div>

            <div data-demo="field-summary">
              <TextArea
                htmlMaxLength={1000}
                label={t(lang, 'app.form.summary')}
                description={t(lang, 'app.form.summaryHelp')}
                value={values.summary}
                onChange={(v) => set('summary', v)}
                rows={3}
                isOptional
              />
            </div>

            <div data-demo="field-kind">
              <RadioList label={t(lang, 'app.form.kind')} value={values.kind} onChange={(v) => set('kind', v)} orientation="horizontal">
                {designKinds.map((k) => (
                  <RadioListItem
                    key={k}
                    value={k}
                    label={t(lang, k === 'prompt' ? 'app.form.kindPrompt' : 'app.form.kindReverse')}
                  />
                ))}
              </RadioList>
            </div>

            <div data-demo="field-engine">
              <RadioList label={t(lang, 'app.form.engine')} value={values.engine} onChange={(v) => set('engine', v)} orientation="horizontal">
                {engines.map((en) => (
                  <RadioListItem key={en} value={en} label={engineLabels[en]} />
                ))}
              </RadioList>
            </div>
          </section>

          <section className="df-section card stack" aria-labelledby="df-files">
            <h2 id="df-files">{t(lang, 'app.form.sectionFiles')}</h2>

            <div data-demo="field-prompt">
              <TextArea
                htmlMaxLength={8000}
                label={t(lang, 'app.form.prompt')}
                value={values.prompt}
                onChange={(v) => set('prompt', v)}
                rows={6}
                isOptional
              />
            </div>

            <div data-demo="field-image">
              <FileInput
                label={t(lang, 'app.form.image')}
                description={t(lang, 'app.form.imageHelp')}
                value={imageFile}
                onChange={pickImage}
                accept="image/png,image/jpeg,image/webp"
                isOptional
                status={fieldErrors.image ? { type: 'error', message: fieldErrors.image } : undefined}
              />
            </div>
            <Preview className="df-preview-inline" src={shownImage} alt={imageAlt} empty={previewEmpty} />

            <div data-demo="field-skills">
              <FileInput
                label={t(lang, 'app.form.skills')}
                description={t(lang, 'app.form.filesHelp')}
                value={[]}
                onChange={(f) => pickFiles('skill', f)}
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                isMultiple
                isOptional
                status={fieldErrors.skill ? { type: 'error', message: fieldErrors.skill } : undefined}
              />
            </div>

            <div data-demo="field-agents">
              <FileInput
                label={t(lang, 'app.form.agents')}
                description={t(lang, 'app.form.filesHelp')}
                value={[]}
                onChange={(f) => pickFiles('agent', f)}
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                isMultiple
                isOptional
                status={fieldErrors.agent ? { type: 'error', message: fieldErrors.agent } : undefined}
              />
            </div>
          </section>
        </div>

        <div className="df-side">
          <Preview className="df-preview-side" src={shownImage} alt={imageAlt} empty={previewEmpty} />

          <section className="df-section card stack" aria-labelledby="share-title">
            <div className="stack" style={{ ['--gap' as string]: 'var(--s1)' }}>
              <h2 id="share-title">{t(lang, 'app.form.shareTitle')}</h2>
              <p className="hint">{t(lang, 'app.form.shareHelp')}</p>
            </div>
            <div className="df-share-list">
              <div className="df-share-row" data-demo="share-prompt">
                <Switch
                  label={t(lang, 'app.form.sharePrompt')}
                  description={t(lang, 'app.form.sharePromptHelp')}
                  value={values.sharePrompt}
                  onChange={(v) => set('sharePrompt', v)}
                />
              </div>
              <div className="df-share-row" data-demo="share-image">
                <Switch
                  label={t(lang, 'app.form.shareImage')}
                  description={t(lang, 'app.form.shareImageHelp')}
                  value={values.shareImage}
                  onChange={(v) => set('shareImage', v)}
                />
              </div>
              {items.length === 0 && (
                <div className="df-share-row">
                  <p className="hint">{t(lang, 'app.form.shareNoFiles')}</p>
                </div>
              )}
              {items.map((item) => (
                <div key={item.key} className="df-share-row df-file">
                  <div data-demo="share-file" data-file-name={item.name}>
                    <Switch
                      label={t(lang, 'app.form.shareFile', { name: item.name })}
                      description={t(lang, 'app.form.shareFileHelp')}
                      value={item.shared}
                      onChange={(v) => setItemShared(item.key, v)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label={t(lang, 'app.form.removeFile', { name: item.name })}
                    title={t(lang, 'app.form.removeFile', { name: item.name })}
                    onClick={() => removeItem(item)}
                  >
                    <Icon name="cross" size={16} />
                  </button>
                  <div className="df-file-meta">
                    <span className="badge">{t(lang, item.kind === 'agent' ? 'app.form.fileAgent' : 'app.form.fileSkill')}</span>
                    {item.file && <span>{t(lang, 'app.form.fileSize', { size: Math.max(1, Math.round(item.file.size / 1024)) })}</span>}
                  </div>
                </div>
              ))}
              <div className="df-public" data-demo="field-public">
                <Switch
                  label={t(lang, 'app.form.public')}
                  description={t(lang, 'app.form.publicHelp')}
                  value={values.isPublic}
                  onChange={(v) => set('isPublic', v)}
                />
              </div>
            </div>
          </section>

          {formError && (
            <p role="alert" className="badge fail" style={{ alignSelf: 'flex-start' }}>
              <Icon name="alert" size={16} />
              {t(lang, formError)}
            </p>
          )}

          <button
            data-demo="save-design"
            type="submit"
            className="btn primary"
            style={{ width: '100%', minHeight: 48 }}
            aria-busy={saving}
            disabled={saving}
          >
            {t(lang, saving ? 'app.form.saving' : 'app.form.save')}
          </button>
        </div>
      </div>

      {designId && (
        <div className="df-danger">
          <button
            data-demo="delete-design"
            type="button"
            className="btn danger small df-danger-btn"
            onClick={() => setConfirmOpen(true)}
          >
            {t(lang, 'app.form.delete')}
          </button>
        </div>
      )}

      <Dialog isOpen={confirmOpen} onOpenChange={setConfirmOpen} width={420}>
        <DialogHeader title={t(lang, 'app.form.deleteConfirmTitle')} onOpenChange={setConfirmOpen} />
        <div className="stack" style={{ padding: 16 }}>
          <p>{t(lang, 'app.form.deleteConfirmBody', { title: values.title })}</p>
          <div className="row">
            <Button
              data-demo="confirm-delete"
              variant="destructive"
              label={t(lang, 'app.form.deleteConfirm')}
              isLoading={deleting}
              onClick={remove}
            />
            <Button label={t(lang, 'app.form.cancel')} onClick={() => setConfirmOpen(false)} />
          </div>
        </div>
      </Dialog>
    </form>
  );
}
