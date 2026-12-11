import { common } from './common';
import { landing } from './landing';
import { app } from './app';
import { pub } from './public';
import { defaultLang, langs, type Lang } from './core';

export { defaultLang, langs };
export type { Lang };

const all = [common, landing, app, pub] as const;
export type Key = keyof (typeof common.en & typeof landing.en & typeof app.en & typeof pub.en);

export function t(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let text = '';
  for (const d of all) {
    const found = (d[lang] as Record<string, string> | undefined)?.[key] ?? (d.en as Record<string, string>)[key];
    if (found !== undefined) { text = found; break; }
  }
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));
}
