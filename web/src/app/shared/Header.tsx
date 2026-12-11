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
  return (
    <header className="app-header">
      <div className="wrap">
        <a href="/" style={{ color: 'var(--text)', textDecoration: 'none', font: '600 1.05rem var(--font-heading)' }}>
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
          <button className="btn ghost small" type="button" onClick={toggle} aria-label={t(lang, 'common.theme.toggle')}>
            <Icon name="sun" />
          </button>
        </nav>
      </div>
    </header>
  );
}
