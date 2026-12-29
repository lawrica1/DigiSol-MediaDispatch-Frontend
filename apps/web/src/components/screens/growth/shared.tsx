'use client';
/** Shared pieces for the money, messaging, AI and SEO screens (3.5). */
import { MessageSquare, Search, Sparkles, Video } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

export const CREDIT_KINDS = ['ai', 'sms', 'seo', 'video'] as const;
export const CREDIT_ICONS = { ai: Sparkles, sms: MessageSquare, seo: Search, video: Video };

export const payTone = (s: string) =>
  s === 'succeeded' ? 'ok' : s === 'failed' || s === 'expired' ? 'bad' : s === 'refunded' ? 'info' : 'warn';

/** A status word in the user's language, with its colour as a second cue (never colour alone). */
export function StatusBadge({
  status,
  tone,
}: {
  status: string;
  tone?: 'ok' | 'warn' | 'bad' | 'navy' | 'info';
}) {
  const t = useTranslations('grw');
  const label = t.has(`status.${status}` as never) ? t(`status.${status}` as never) : status;
  return <Badge tone={tone ?? 'navy'}>{label}</Badge>;
}

/** Sandbox banner: nothing real happens (no money moves, nothing is sent, answers are canned). */
export function SandboxBanner({ show, kind }: { show: boolean; kind: 'payments' | 'sms' | 'ai' | 'seo' }) {
  const t = useTranslations('grw');
  if (!show) return null;
  return (
    <p className="rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn" role="note">
      <b>{t('sandbox')}</b> · {t(`sandboxNote.${kind}` as never)}
    </p>
  );
}

export const kindLabel = (t: ReturnType<typeof useTranslations>, k: string) =>
  t.has(`kind.${k}` as never) ? t(`kind.${k}` as never) : k.toUpperCase();

/** A fresh key per purchase attempt: a double click or a retry after a lost answer returns the same payment. */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `ck-${crypto.randomUUID()}`
    : `ck-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
