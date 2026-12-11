import { useEffect, useState } from 'react';
import { defaultLang, langs, type Lang } from './core';

function current(): Lang {
  const v = document.documentElement.lang as Lang;
  return langs.includes(v) ? v : defaultLang;
}

export function useLang(): Lang {
  const [lang, setLang] = useState<Lang>(current);
  useEffect(() => {
    const on = () => setLang(current());
    window.addEventListener('site:lang', on);
    return () => window.removeEventListener('site:lang', on);
  }, []);
  return lang;
}
