import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { useSession } from '../../lib/session';
import { Icon } from '../shared/Icon';
import { Loading } from '../shared/ui';
import { goTo, readNext } from './next';

export default function Callback() {
  const lang = useLang();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { loading, user } = useSession();
  const { next } = readNext(params.get('next'));
  const hashError = new URLSearchParams(window.location.hash.slice(1)).has('error');
  const errored = params.has('error') || hashError;

  useEffect(() => {
    if (user && !errored) goTo(next, navigate);
  }, [user, errored, next, navigate]);

  if (errored || (!loading && !user)) {
    return (
      <div className="card stack" style={{ maxWidth: 440, marginInline: 'auto' }}>
        <h1 style={{ fontSize: 'var(--text-h2)' }}>{t(lang, 'app.callback.title')}</h1>
        <p role="alert" className="badge fail">
          <Icon name="alert" size={16} />
          {t(lang, 'app.callback.failed')}
        </p>
        <Link className="btn primary" to={`/login?next=${encodeURIComponent(next)}`}>
          {t(lang, 'app.callback.retry')}
        </Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <h1 style={{ fontSize: 'var(--text-h2)' }}>{t(lang, 'app.callback.busy')}</h1>
      <Loading />
    </div>
  );
}
