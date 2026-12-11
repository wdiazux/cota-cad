import { NavLink, Link } from 'react-router';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from './Icon';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';

export function Header() {
  const lang = useLang();
  const { user } = useSession();
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try { localStorage.setItem('site.theme', next); } catch { /* storage unavailable */ }
    window.dispatchEvent(new Event('site:theme'));
  };
  const switchLang = () => {
    const next = lang === 'es' ? 'en' : 'es';
    document.documentElement.lang = next;
    try { localStorage.setItem('site.lang', next); } catch { /* storage unavailable */ }
    window.dispatchEvent(new Event('site:lang'));
  };
  return (
    <header className="app-header">
      <div className="wrap">
        <a className="row" href={lang === 'es' ? '/es/' : '/'} style={{ gap: 10, color: 'var(--text)', textDecoration: 'none', font: '600 1.05rem var(--font-heading)' }}>
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
            <path d="M16 4 27 10v12l-11 6L5 22V10Z" stroke="var(--accent)" strokeWidth="1.75" />
            <path d="m16 16 11-6M16 16 5 10M16 16v12" stroke="var(--accent)" strokeWidth="1.75" />
            <path d="M4 31h24" stroke="var(--cta)" strokeWidth="1.75" />
          </svg>
          {t(lang, 'common.brand')}
        </a>
        <nav>
          <NavLink className="btn ghost small" to="/explore">{t(lang, 'app.nav.explore')}</NavLink>
          {user && <NavLink className="btn ghost small" to="/" end>{t(lang, 'app.nav.mine')}</NavLink>}
          {user && <Link className="btn small primary" to="/new">{t(lang, 'app.nav.new')}</Link>}
          {user ? (
            <Button label={t(lang, 'app.nav.signout')} variant="secondary" size="sm" onClick={() => supabase.auth.signOut()} />
          ) : (
            <Button label={t(lang, 'app.nav.signin')} variant="primary" size="sm" href="/app/login" />
          )}
          <button className="btn ghost small" type="button" onClick={switchLang} aria-label={t(lang, 'common.lang.switch')}>
            {t(lang, 'common.lang.other')}
          </button>
          <button className="btn ghost small" type="button" onClick={toggle} aria-label={t(lang, 'common.theme.toggle')}>
            <Icon name="sun" />
          </button>
        </nav>
      </div>
    </header>
  );
}
