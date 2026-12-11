import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { Icon } from '../shared/Icon';
import { goTo, readNext } from './next';
import '../main/main.css';

export default function Login() {
  const lang = useLang();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { loading, user } = useSession();
  const { next, bad } = readNext(params.get('next'));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (user) goTo(next, navigate);
  }, [user, next, navigate]);

  async function signIn() {
    setBusy(true);
    setFailed(false);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: `${window.location.origin}/app/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="card stack" style={{ maxWidth: 440, marginInline: 'auto' }}>
      <h1 style={{ fontSize: 'var(--text-h2)' }}>{t(lang, 'app.login.title')}</h1>
      <p className="lede">{t(lang, 'app.login.lead')}</p>
      {bad && <p role="status" className="hint">{t(lang, 'app.login.badNext')}</p>}
      {loading ? (
        <Skeleton height={44} />
      ) : (
        <button type="button" className="btn primary" data-demo="github-signin" onClick={signIn} aria-busy={busy} disabled={busy}>
          <svg className="mine-gh" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
          </svg>
          {busy ? t(lang, 'app.login.busy') : t(lang, 'app.login.github')}
        </button>
      )}
      {failed && (
        <p role="alert" className="error">
          <Icon name="alert" size={16} /> {t(lang, 'app.login.failed')}
        </p>
      )}
    </div>
  );
}
