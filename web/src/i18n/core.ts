export const langs = ['en'] as const;
export type Lang = (typeof langs)[number];
export const defaultLang: Lang = 'en';

export function define<K extends string>(dict: Record<Lang, Record<K, string>>) {
  return dict;
}
