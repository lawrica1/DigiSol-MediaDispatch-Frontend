'use client';
/** Client review (public): the post as it will go out, and approve, reject or ask for changes. */
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { PLATFORM_LABEL } from '@/lib/publishing';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { LocaleSwitch } from '@/components/shell/locale-switch';
import { useFmt } from './shared';

interface GuestView {
  state: 'active' | 'expired' | 'revoked' | 'used';
  workspace: string;
  guestName?: string | null;
  expiresAt?: string | null;
  decision: string | null;
  post: {
    title: string | null;
    body: string;
    media: { kind: string; url: string | null; alt: string | null }[];
    versions: {
      platform: string;
      channelName: string | null;
      format: string | null;
      title: string | null;
      body: string;
      link: string | null;
    }[];
    runAt: string | null;
  } | null;
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function GuestReview({ token }: { token: string }) {
  const t = useTranslations('eng');
  const f = useFmt();
  const valid = TOKEN.test(token);
  const [view, setView] = useState<GuestView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    api<GuestView>(`/review/${token}`, { noRefresh: true })
      .then((v) => {
        if (!alive) return;
        setView(v);
        if (v.guestName) setName(v.guestName);
      })
      .catch(
        (e: unknown) => alive && setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e))),
      );
    return () => {
      alive = false;
    };
  }, [token, valid]);

  const decide = async (decision: 'approved' | 'rejected' | 'changes_requested') => {
    setBusy(true);
    setError(null);
    try {
      await api(`/review/${token}`, {
        method: 'POST',
        body: { decision, name, ...(comment.trim() ? { comment } : {}) },
        noRefresh: true,
      });
      setResult(decision);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e)));
    } finally {
      setBusy(false);
    }
  };

  const stamp = (d: string | null | undefined) =>
    d
      ? new Intl.DateTimeFormat(f.tag, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Africa/Douala',
        }).format(new Date(d))
      : '–';
  const needsWhy = !comment.trim();

  return (
    <main id="main" className="min-h-dvh bg-panel px-4 py-8">
      <div className="mx-auto w-full max-w-2xl rounded-xl border border-line bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/DigiSol-Group-logo.svg"
              alt="DigiSol Group"
              width={92}
              height={47}
              className="h-9 w-auto"
            />
            <span className="border-l border-line pl-2 text-sm font-semibold text-foreground">
              MediaDispatch
            </span>
          </div>
          <LocaleSwitch />
        </div>
        <h1 className="text-xl font-semibold text-foreground">{t('guest.title')}</h1>
        {!valid ? <Alert tone="bad">{t('guest.invalid')}</Alert> : null}
        {error && !view ? (
          <Alert tone="bad">{error.status === 404 ? t('guest.invalid') : error.message}</Alert>
        ) : null}
        {valid && !view && !error ? (
          <p role="status" className="py-6 text-sm text-ink-soft">
            {t('guest.loading')}
          </p>
        ) : null}
        {view && view.state !== 'active' && !result ? (
          <Alert tone="warn">
            {t(`guest.state.${view.state}` as 'guest.state.used', {
              decision: view.decision ? t(`decision.${view.decision}` as never) : '',
            })}
          </Alert>
        ) : null}
        {result ? (
          <Alert tone="ok">{t('guest.thanks', { decision: t(`decision.${result}` as never) })}</Alert>
        ) : null}
        {view?.post && view.state === 'active' && !result ? (
          <>
            <p className="mt-1 text-sm text-ink-soft">
              {t('guest.intro', { workspace: view.workspace, until: stamp(view.expiresAt) })}
            </p>
            <section className="mt-4 rounded-lg border border-line p-4" aria-labelledby="gr-post">
              <h2 id="gr-post" className="font-semibold">
                {view.post.title ?? t('guest.post')}
              </h2>
              {view.post.runAt ? (
                <p className="text-xs text-ink-soft">
                  {t('guest.goesOut', { when: stamp(view.post.runAt) })}
                </p>
              ) : null}
              <p className="mt-2 whitespace-pre-wrap text-sm">{view.post.body}</p>
              {view.post.media.length ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {view.post.media.map((m, i) =>
                    m.url && m.kind === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={i}
                        src={m.url}
                        alt={m.alt ?? ''}
                        className="w-full rounded border border-line"
                      />
                    ) : m.url && m.kind === 'video' ? (
                      <video
                        key={i}
                        src={m.url}
                        controls
                        className="w-full rounded border border-line"
                        aria-label={m.alt ?? t('guest.video')}
                      />
                    ) : null,
                  )}
                </div>
              ) : null}
            </section>
            {view.post.versions.length ? (
              <section className="mt-4" aria-labelledby="gr-versions">
                <h2 id="gr-versions" className="text-sm font-semibold">
                  {t('guest.perChannel')}
                </h2>
                <ul className="mt-2 flex flex-col gap-2">
                  {view.post.versions.map((v, i) => (
                    <li key={i} className="rounded border border-line-soft p-3 text-sm">
                      <p className="text-xs font-medium text-ink-soft">
                        {PLATFORM_LABEL[v.platform] ?? v.platform}
                        {v.channelName ? ` · ${v.channelName}` : ''}
                      </p>
                      {v.title ? <p className="font-medium">{v.title}</p> : null}
                      <p className="whitespace-pre-wrap">{v.body}</p>
                      {v.link ? <p className="break-all text-xs text-info">{v.link}</p> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <form method="post" className="mt-5 flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
              <Field label={t('guest.yourName')} htmlFor="gr-name">
                <Input
                  id="gr-name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field label={t('guest.comment')} htmlFor="gr-comment" hint={t('guest.commentHint')}>
                <Textarea
                  id="gr-comment"
                  rows={3}
                  maxLength={2000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="bg-card"
                />
              </Field>
              {error ? <Alert tone="bad">{error.message}</Alert> : null}
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy || !name.trim()} onClick={() => void decide('approved')}>
                  {t('guest.approve')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !name.trim() || needsWhy}
                  onClick={() => void decide('changes_requested')}
                >
                  {t('guest.changes')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy || !name.trim() || needsWhy}
                  onClick={() => void decide('rejected')}
                >
                  {t('guest.reject')}
                </Button>
              </div>
              <p className="text-xs text-ink-faint">{t('guest.oneDecision')}</p>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}
