import { Link } from 'react-router';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';

export default function NotFound() {
  const lang = useLang();
  return (
    <div className="stack">
      <h1>{t(lang, 'common.notFound.title')}</h1>
      <p>{t(lang, 'common.notFound.body')}</p>
      <Link className="btn" to="/explore">{t(lang, 'app.nav.explore')}</Link>
    </div>
  );
}
