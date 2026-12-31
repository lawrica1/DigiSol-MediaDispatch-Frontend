'use client';
import { Moon, Sun, Gauge } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PREF, writeCookie } from '@/lib/cookies';
import { Button } from '@/components/ui/button';

const btn = 'text-ink-soft aria-pressed:bg-accent aria-pressed:text-accent-foreground';

export function useTheme(initial: 'light' | 'dark') {
  const [theme, setTheme] = useState(initial);
  const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
  return {
    theme,
    next,
    toggle: () => {
      document.documentElement.dataset.theme = next;
      writeCookie(PREF.theme, next);
      setTheme(next);
    },
  };
}

export function useLowBandwidth(initial: boolean) {
  const [on, setOn] = useState(initial);
  return {
    on,
    toggle: () => {
      const v = !on;
      document.documentElement.dataset.lb = v ? '1' : '0';
      // Web fonts are only requested when low-bandwidth mode is off.
      if (!v && !document.getElementById('md-fonts')) {
        const l = document.createElement('link');
        l.id = 'md-fonts';
        l.rel = 'stylesheet';
        l.href = '/fonts/plex.css';
        document.head.appendChild(l);
      }
      writeCookie(PREF.lowBandwidth, v ? '1' : '0');
      setOn(v);
    },
  };
}

export function ThemeToggle({ initial }: { initial: 'light' | 'dark' }) {
  const t = useTranslations('shell');
  const { theme, next, toggle } = useTheme(initial);
  return (
    <Button
      variant="outline"
      size="icon"
      className={btn}
      aria-label={t(next === 'dark' ? 'darkMode' : 'lightMode')}
      title={t(next === 'dark' ? 'darkMode' : 'lightMode')}
      onClick={toggle}
    >
      {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
    </Button>
  );
}

export function LowBandwidthToggle({ initial }: { initial: boolean }) {
  const t = useTranslations('shell');
  const { on, toggle } = useLowBandwidth(initial);
  return (
    <Button
      variant="outline"
      size="icon"
      className={btn}
      aria-pressed={on}
      aria-label={t('lowBandwidth')}
      title={t(on ? 'lowBandwidthOn' : 'lowBandwidthOff')}
      onClick={toggle}
    >
      <Gauge aria-hidden />
    </Button>
  );
}
