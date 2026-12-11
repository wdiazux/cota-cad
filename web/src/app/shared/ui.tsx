import { Button } from '@astryxdesign/core/Button';
import { Icon } from './Icon';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';

export function Loading() {
  const lang = useLang();
  return <p role="status" className="mono" style={{ color: 'var(--text-muted)' }}>{t(lang, 'common.loading')}</p>;
}

export function Failed({ onRetry }: { onRetry?: () => void }) {
  const lang = useLang();
  return (
    <div role="alert" className="stack">
      <span className="badge fail"><Icon name="alert" size={16} />{t(lang, 'common.failed')}</span>
      {onRetry && <Button label={t(lang, 'common.retry')} onClick={onRetry} />}
    </div>
  );
}

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="stack">
      <h1>{title}</h1>
    </div>
  );
}
