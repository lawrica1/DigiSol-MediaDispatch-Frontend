'use client';
import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Cloudflare Turnstile widget. Renders nothing when no site key is configured (local development). */
export function Turnstile({
  onToken,
  locale,
}: {
  onToken: (token: string | undefined) => void;
  locale: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!SITE_KEY || !box.current) return;
    let id: string | undefined;
    const mount = () => {
      if (box.current && window.turnstile)
        id = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          language: locale,
          callback: onToken,
          'expired-callback': () => onToken(undefined),
        });
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement('script');
      s.src = SRC;
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => {
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [onToken, locale]);
  if (!SITE_KEY) return null;
  return <div ref={box} className="min-h-[65px]" />;
}
