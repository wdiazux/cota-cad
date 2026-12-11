import { useEffect, useRef } from 'react';
import { t } from '../../i18n';
import { useLang } from '../../i18n/react';
import type { DesignKind, Engine } from './data';

function Svg({ d }: { d: string }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

export function ExampleBadge() {
  return (
    <span className="badge soon">
      <Svg d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3Z" />
      {t(useLang(), 'public.example')}
    </span>
  );
}

export function KindLabel({ kind }: { kind: DesignKind }) {
  return <>{t(useLang(), kind === 'reverse' ? 'public.kind.reverse' : 'public.kind.prompt')}</>;
}

export function EngineLabel({ engine }: { engine: Engine }) {
  return <>{t(useLang(), `public.engine.${engine}` as const)}</>;
}

export function ReplicateCount({ count }: { count: number }) {
  const lang = useLang();
  const ref = useRef<HTMLSpanElement>(null);
  const previous = useRef(count);
  useEffect(() => {
    if (previous.current === count) return;
    previous.current = count;
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current.animate(
      [
        { color: 'var(--accent)', transform: 'scale(1.15)' },
        { color: 'inherit', transform: 'scale(1)' },
      ],
      { duration: 900, easing: 'ease-out' },
    );
  }, [count]);
  return (
    <span ref={ref} className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4em', transformOrigin: 'left center' }}>
      <Svg d="M8 8h11v11H8zM5 16V5h11" />
      {count === 1 ? t(lang, 'public.replicates.one') : t(lang, 'public.replicates', { count })}
    </span>
  );
}
