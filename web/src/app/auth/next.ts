import type { NavigateFunction } from 'react-router';

export const DEFAULT_NEXT = '/app/';
const BASENAME = '/app';

export function readNext(raw: string | null): { next: string; bad: boolean } {
  if (!raw) return { next: DEFAULT_NEXT, bad: false };
  const ok =
    raw.startsWith('/') &&
    !raw.startsWith('//') &&
    !raw.includes('\\') &&
    new URL(raw, window.location.origin).origin === window.location.origin;
  return ok ? { next: raw, bad: false } : { next: DEFAULT_NEXT, bad: true };
}

export function goTo(next: string, navigate: NavigateFunction) {
  if (next === BASENAME || next.startsWith(BASENAME + '/') || next.startsWith(BASENAME + '?')) {
    navigate(next.slice(BASENAME.length) || '/', { replace: true });
  } else {
    window.location.replace(next);
  }
}
