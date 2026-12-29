'use client';
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL, statusTone, useLiveStatus, type Channel, type PlatformInfo } from '@/lib/publishing';
import { Alert } from '@/components/ui/alert';
import { backKey } from '@/components/shell/back-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Checkbox, Input, Select } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';

const roles = (me: Me) => (me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles);

type Msg = { tone: 'ok' | 'bad' | 'warn'; text: string } | null;
function useAct(reload: () => Promise<void>) {
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    setBusy(true);
    try {
      await fn();
      if (ok) setMsg({ tone: 'ok', text: ok });
      await reload();
    } catch (e) {
      setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return { msg, setMsg, busy, act };
}

export function HealthBadge({ health }: { health: string }) {
  const t = useTranslations('pub');
  return <Badge tone={statusTone(health)}>{t(`health.${health}` as never)}</Badge>;
}

/** Channels › Connected Accounts */
export function ConnectedAccounts({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const date = useDate();
  const { data, error, loading, reload } = useResource<Channel[]>('/channels');
  const { msg, busy, act } = useAct(reload);
  useLiveStatus(useCallback(() => void reload(), [reload]));
  const manage = can(roles(me), 'channel:manage');
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  return (
    <div className="flex flex-col gap-3">
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      {data?.length ? (
        <Table>
          <thead>
            <tr>
              <Th>{t('channel')}</Th>
              <Th>{t('platform')}</Th>
              <Th>{t('healthCol')}</Th>
              <Th>{t('tokenExpires')}</Th>
              <Th>{t('connectedOn')}</Th>
              {manage ? (
                <Th>
                  <span className="sr-only">{t('actions')}</span>
                </Th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <Tr key={c.id}>
                <Td className="font-medium">
                  {c.name}
                  {c.handle ? (
                    <span className="ml-1 font-mono text-xs text-ink-faint">@{c.handle}</span>
                  ) : null}
                </Td>
                <Td>{PLATFORM_LABEL[c.platform] ?? c.platform}</Td>
                <Td>
                  <HealthBadge health={c.health} />
                </Td>
                <Td className="font-mono text-xs">
                  {c.expiresInDays === null ? t('noExpiry') : t('inDays', { n: c.expiresInDays })}
                </Td>
                <Td className="text-xs">{date(c.createdAt)}</Td>
                {manage ? (
                  <Td>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t('confirmDisconnect', { name: c.name })))
                          void act(
                            () => api(`/channels/${c.id}`, { method: 'DELETE' }),
                            t('disconnected', { name: c.name }),
                          );
                      }}
                    >
                      {t('disconnect')}
                    </Button>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <Empty>{t('noChannels')}</Empty>
      )}
    </div>
  );
}

/** Channels › Add Channel: consent flow, account choice after the redirect, Telegram manual connect. */
export function AddChannel({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const { data, error, loading, reload } = useResource<PlatformInfo[]>('/channels/platforms');
  const { msg, setMsg, busy, act } = useAct(reload);
  const [pick, setPick] = useState<{
    id: string;
    platform: string;
    accounts: { index: number; name: string; handle: string | null }[];
  } | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [chat, setChat] = useState('');
  const allowed = can(roles(me), 'channel:connect');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const err = q.get('error');
    const p = q.get('pick');
    if (err)
      setMsg({
        tone: 'bad',
        text: t(
          `connectError.${['expired', 'denied', 'exchange', 'no_accounts', 'signed_out'].includes(err) ? err : 'exchange'}` as never,
        ),
      });
    if (p && /^[A-Za-z0-9_-]{10,64}$/.test(p)) {
      api<{ platform: string; accounts: { index: number; name: string; handle: string | null }[] }>(
        `/channels/pick/${p}`,
      ).then(
        (r) => {
          setPick({ id: p, ...r });
          setChosen(r.accounts.map((a) => a.index));
        },
        (e: unknown) => setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) }),
      );
    }
  }, [setMsg, t]);

  if (!allowed) return <Alert tone="warn">{t('needConnectPermission')}</Alert>;
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  return (
    <div className="flex flex-col gap-4">
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      {pick ? (
        <Card>
          <CardTitle>
            {t('chooseAccounts', { platform: PLATFORM_LABEL[pick.platform] ?? pick.platform })}
          </CardTitle>
          <form
            method="post"
            className="mt-3 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(
                async () => {
                  await api(`/channels/pick/${pick.id}`, { method: 'POST', body: { indexes: chosen } });
                  setPick(null);
                  // drop ?pick= but keep where Back goes
                  const from = sessionStorage.getItem(backKey('channels/add-channel'));
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + (from ? `?from=${from}` : ''),
                  );
                },
                t('accountsConnected', { n: chosen.length }),
              );
            }}
          >
            {pick.accounts.map((a) => (
              <label key={a.index} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={chosen.includes(a.index)}
                  onChange={(e) =>
                    setChosen(e.target.checked ? [...chosen, a.index] : chosen.filter((x) => x !== a.index))
                  }
                />
                <span className="font-medium">{a.name}</span>
                {a.handle ? <span className="font-mono text-xs text-ink-faint">@{a.handle}</span> : null}
              </label>
            ))}
            <div>
              <Button type="submit" disabled={busy || chosen.length === 0}>
                {t('connectChosen')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((p) => (
          <Card key={p.platform} data-testid={`platform-${p.platform}`}>
            <div className="flex items-start justify-between gap-2">
              <CardTitle>{PLATFORM_LABEL[p.platform] ?? p.name}</CardTitle>
              {p.configured ? null : <Badge tone="warn">{t('notConfigured')}</Badge>}
            </div>
            <p className="mt-1 text-xs text-ink-soft">{t(`platformNote.${p.platform}` as never)}</p>
            {p.connectFlow === 'oauth' ? (
              <Button
                className="mt-3"
                size="sm"
                disabled={!p.configured || busy}
                aria-label={t('connectPlatform', { platform: PLATFORM_LABEL[p.platform] ?? p.name })}
                onClick={() =>
                  void act(async () => {
                    const r = await api<{ url: string }>('/channels/connect', {
                      method: 'POST',
                      body: { platform: p.platform },
                    });
                    window.location.assign(r.url);
                  })
                }
              >
                {t('connect')}
              </Button>
            ) : (
              <form
                method="post"
                className="mt-3 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(
                    () => api('/channels/manual', { method: 'POST', body: { platform: p.platform, chat } }),
                    t('accountsConnected', { n: 1 }),
                  ).then(() => setChat(''));
                }}
              >
                <Field label={t('telegramChat')} htmlFor={`chat-${p.platform}`} hint={t('telegramHint')}>
                  <Input
                    id={`chat-${p.platform}`}
                    required
                    minLength={2}
                    placeholder="@digisol_channel"
                    value={chat}
                    onChange={(e) => setChat(e.target.value)}
                  />
                </Field>
                <div>
                  <Button type="submit" size="sm" disabled={!p.configured || busy}>
                    {t('connect')}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Channels › Channel Health (also Dashboard › Channel Health) */
export function ChannelHealth() {
  const t = useTranslations('pub');
  const date = useDate();
  const { data, error, loading, reload } = useResource<Channel[]>('/channels');
  const { msg, busy, act } = useAct(reload);
  useLiveStatus(useCallback(() => void reload(), [reload]));
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  const attention = (data ?? []).filter((c) => c.health !== 'connected');
  return (
    <div className="flex flex-col gap-3">
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      {data?.length ? (
        <>
          <Alert tone={attention.length ? 'warn' : 'ok'}>
            {attention.length ? t('attentionCount', { n: attention.length }) : t('allHealthy')}
          </Alert>
          <Table>
            <thead>
              <tr>
                <Th>{t('channel')}</Th>
                <Th>{t('healthCol')}</Th>
                <Th>{t('detail')}</Th>
                <Th>{t('lastChecked')}</Th>
                <Th>
                  <span className="sr-only">{t('actions')}</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <Tr key={c.id}>
                  <Td className="font-medium">
                    {c.name} <span className="text-xs text-ink-faint">· {PLATFORM_LABEL[c.platform]}</span>
                  </Td>
                  <Td>
                    <HealthBadge health={c.health} />
                  </Td>
                  <Td className="max-w-[360px] text-xs text-ink-soft">{c.healthDetail ?? '·'}</Td>
                  <Td className="text-xs">{date(c.lastHealthAt)}</Td>
                  <Td>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          () => api(`/channels/${c.id}/health`, { method: 'POST' }),
                          t('checked', { name: c.name }),
                        )
                      }
                    >
                      {t('checkNow')}
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      ) : (
        <Empty>{t('noChannels')}</Empty>
      )}
    </div>
  );
}

const mb = (b: number) =>
  b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(0)} GB` : `${Math.round(b / 1024 ** 2)} MB`;
const dur = (s: number) =>
  s >= 3600 ? `${Math.round(s / 3600)} h` : s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`;

/** Channels › Platform Limits: the same rules Preflight checks, with sources and the date they were checked. */
export function PlatformLimits() {
  const t = useTranslations('pub');
  const { data, error, loading } = useResource<PlatformInfo[]>('/channels/platforms');
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('limitsIntro')}</p>
      <Table>
        <thead>
          <tr>
            <Th>{t('platform')}</Th>
            <Th>{t('textLimit')}</Th>
            <Th>{t('mediaPerPost')}</Th>
            <Th>{t('imageMax')}</Th>
            <Th>{t('videoLimits')}</Th>
            <Th>{t('rateLimits')}</Th>
            <Th>{t('checkedOn')}</Th>
          </tr>
        </thead>
        <tbody>
          {data?.map((p) => (
            <Tr key={p.platform}>
              <Td className="font-medium">{PLATFORM_LABEL[p.platform]}</Td>
              <Td className="font-mono text-xs">
                {p.limits.text.max.toLocaleString()}
                {p.limits.text.measure === 'x' ? ` (${t('weighted')})` : ''}
              </Td>
              <Td className="font-mono text-xs">
                {p.limits.media.min}–{p.limits.media.max}
              </Td>
              <Td className="font-mono text-xs">
                {p.limits.media.image ? mb(p.limits.media.image.maxBytes) : '·'}
              </Td>
              <Td className="font-mono text-xs">
                {p.limits.media.video
                  ? `${mb(p.limits.media.video.maxBytes)}, ${dur(p.limits.media.video.minSec)}–${dur(p.limits.media.video.maxSec)}`
                  : '·'}
              </Td>
              <Td className="max-w-[280px] text-xs text-ink-soft">
                {p.limits.rates.map((r) => r.note).join(' · ') || '·'}
              </Td>
              <Td className="font-mono text-xs">
                <a
                  className="text-info underline-offset-2 hover:underline"
                  href={p.limits.sources[0]}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {p.limits.checked}
                </a>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/** Channels › Posting Rules: signature, default hashtags, Pinterest board, language per channel. */
export function PostingRules({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const locale = useLocale();
  const { data, error, loading, reload } = useResource<Channel[]>('/channels');
  const { msg, busy, act } = useAct(reload);
  const [sel, setSel] = useState<string>('');
  const ch = data?.find((c) => c.id === sel) ?? data?.[0];
  const initial = (c: Channel | undefined) => {
    const r = c?.postingRules ?? {};
    return {
      signature: r.signature ?? '',
      defaultHashtags: (r.defaultHashtags ?? []).join(' '),
      boardId: r.boardId ?? '',
      language: (r.language ?? '') as '' | 'en' | 'fr',
    };
  };
  const [form, setForm] = useState(() => initial(ch));
  const key = ch ? `${ch.id}:${JSON.stringify(ch.postingRules)}` : '';
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setForm(initial(ch));
  }
  const boards =
    useResource<{ id: string; name: string }[]>(
      ch?.platform === 'pinterest' ? `/channels/${ch.id}/targets` : null,
    ).data ?? [];
  const manage = can(roles(me), 'channel:manage');
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  if (!data?.length || !ch) return <Empty>{t('noChannels')}</Empty>;
  return (
    <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
      <Card>
        <Field label={t('channel')} htmlFor="rules-channel">
          <Select id="rules-channel" value={ch.id} onChange={(e) => setSel(e.target.value)}>
            {data.map((c) => (
              <option key={c.id} value={c.id}>
                {PLATFORM_LABEL[c.platform]} · {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <p className="mt-3 text-xs text-ink-soft">{t('rulesIntro')}</p>
      </Card>
      <Card>
        <CardTitle>{t('rulesFor', { name: ch.name })}</CardTitle>
        {msg ? (
          <Alert className="mt-2" tone={msg.tone}>
            {msg.text}
          </Alert>
        ) : null}
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const tags = form.defaultHashtags
              .split(/[\s,]+/)
              .filter(Boolean)
              .map((x) => (x.startsWith('#') ? x : `#${x}`));
            void act(
              () =>
                api(`/channels/${ch.id}/rules`, {
                  method: 'PUT',
                  body: {
                    ...(form.signature ? { signature: form.signature } : {}),
                    ...(tags.length ? { defaultHashtags: tags } : {}),
                    ...(form.boardId ? { boardId: form.boardId } : {}),
                    ...(form.language ? { language: form.language } : {}),
                  },
                }),
              t('rulesSaved'),
            );
          }}
        >
          <Field label={t('signature')} htmlFor="rules-sig" hint={t('signatureHint')}>
            <Input
              id="rules-sig"
              maxLength={300}
              disabled={!manage}
              value={form.signature}
              onChange={(e) => setForm({ ...form, signature: e.target.value })}
            />
          </Field>
          <Field label={t('defaultHashtags')} htmlFor="rules-tags" hint={t('defaultHashtagsHint')}>
            <Input
              id="rules-tags"
              disabled={!manage}
              placeholder="#DigiSol #Buea"
              value={form.defaultHashtags}
              onChange={(e) => setForm({ ...form, defaultHashtags: e.target.value })}
            />
          </Field>
          {ch.platform === 'pinterest' ? (
            <Field label={t('defaultBoard')} htmlFor="rules-board">
              <Select
                id="rules-board"
                disabled={!manage}
                value={form.boardId}
                onChange={(e) => setForm({ ...form, boardId: e.target.value })}
              >
                <option value="">{t('chooseBoard')}</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label={t('postLanguage')} htmlFor="rules-lang">
            <Select
              id="rules-lang"
              disabled={!manage}
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value as '' | 'en' | 'fr' })}
            >
              <option value="">{t('languageAny')}</option>
              <option value="en">{locale === 'fr' ? 'Anglais' : 'English'}</option>
              <option value="fr">{locale === 'fr' ? 'Français' : 'French'}</option>
            </Select>
          </Field>
          {manage ? (
            <div>
              <Button type="submit" disabled={busy}>
                {t('saveRules')}
              </Button>
            </div>
          ) : (
            <Alert tone="info">{t('readOnlyRules')}</Alert>
          )}
        </form>
      </Card>
    </div>
  );
}
