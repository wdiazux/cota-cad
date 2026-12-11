import { useEffect, useState, type ReactNode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import '../../styles/astryx.css';

type Mode = 'dark' | 'light';

function readMode(): Mode {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(readMode);
  useEffect(() => {
    const on = () => setMode(readMode());
    window.addEventListener('site:theme', on);
    return () => window.removeEventListener('site:theme', on);
  }, []);
  return (
    <Theme theme={neutralTheme} mode={mode}>
      {children}
    </Theme>
  );
}
