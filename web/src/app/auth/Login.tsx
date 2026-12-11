import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { Icon } from '../shared/Icon';
import { goTo, readNext } from './next';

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
