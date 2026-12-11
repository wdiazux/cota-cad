export const langs = ['en', 'es'] as const;
export type Lang = (typeof langs)[number];
export const defaultLang: Lang = 'en';

export function define<K extends string>(dict: { en: Record<K, string> } & Partial<Record<Lang, Partial<Record<K, string>>>>) {
  return dict;
}
