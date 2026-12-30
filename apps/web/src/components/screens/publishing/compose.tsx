'use client';
import { can } from '@md/core';
import { useLocale, useTranslations } from 'next-intl';
import { Pencil } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import {
  PLATFORM_LABEL,
  setCurrentPostId,
  useCurrentPostId,
  statusTone,
  useLiveStatus,
  type Channel,
  type FixId,
  type Issue,
  type MediaItem,
  type Post,
  type PostSummary,
  type Version,
} from '@/lib/publishing';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { waitForScan } from '@/components/studio/photo-picker';
import { Uploader } from '../media/media';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ErrorText } from './error-text';
import { PlatformFields } from './platform-fields';

const roles = (me: Me) => (me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles);

type Msg = { tone: 'ok' | 'bad' | 'warn' | 'info'; text: string } | null;

/** The post open in Compose (shared by all six tabs) with save helpers. */
function useComposePost() {
  const { id, ready } = useCurrentPostId();
  const [loaded, setLoaded] = useState<Post | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  /** Set when the API refused to publish because of the workspace's approval workflow. */
  const [approval, setApproval] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return api<Post>(`/posts/${id}`).then(
      (p) => {
        setLoaded(p);
        setError(null);
      },
      (e: unknown) => {
        if (e instanceof ApiError && e.status === 404) setCurrentPostId(null);
        else setError(e instanceof ApiError ? e : new ApiError(0, 'network', String(e)));
      },
    );
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);
  useLiveStatus(
    useCallback(
      (e: { id: string; type: string }) => {
        if (e.type === 'poll' || e.id === id) void load();
      },
      [id, load],
    ),
  );
  // Only the post that is open now (a stale one from before "Start new" is ignored).
  const post = id && loaded?.id === id ? loaded : null;
  const run = async (fn: () => Promise<Post | void>, ok?: string) => {
    setBusy(true);
    setMsg(null);
    setApproval(null);
    try {
      const out = await fn();
      if (out) {
        setLoaded(out);
        setCurrentPostId(out.id);
      }
      if (ok) setMsg({ tone: 'ok', text: ok });
      return true;
    } catch (e) {
      const gate = e instanceof ApiError ? e.fields?.approval : undefined;
      if (gate === 'required' || gate === 'pending') setApproval(gate);
      else setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const open = (pid: string | null) => setCurrentPostId(pid);
  return { id, post, error, ready, msg, setMsg, busy, approval, run, open, reload: load };
}

function NoPost() {
  const t = useTranslations('pub');
  return (
    <Empty>
      {t('noPostOpen')}{' '}
      <Link className="text-info underline" href="/compose/master-post">
        {t('goToMasterPost')}
      </Link>
    </Empty>
  );
}

function PostHeader({ post }: { post: Post }) {
  const t = useTranslations('pub');
  const counts = post.versions.reduce(
    (a, v) => a + v.issues.filter((i) => i.severity === 'blocker').length,
    0,
  );
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" data-testid="post-header">
      <b className="text-foreground">{post.title ?? post.body.slice(0, 60) ?? t('untitled')}</b>
      <Badge tone={statusTone(post.status)}>{t(`status.${post.status}` as never)}</Badge>
      {counts ? <Badge tone="bad">{t('blockers', { n: counts })}</Badge> : null}
    </div>
  );
}

const issueText = (i: Issue, locale: string) => (locale === 'fr' ? i.message.fr : i.message.en);

/** Compose › Master Post: the text every channel starts from, the channels, and recent posts. */
export function MasterPost({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const date = useDate();
  const c = useComposePost();
  const channels = useResource<Channel[]>('/channels');
  const recent = useResource<PostSummary[]>('/posts?limit=20');
  const initial = (p: Post | null) =>
    p
      ? {
          title: p.title ?? '',
          body: p.body,
          link: p.link ?? '',
          hashtags: p.hashtags.join(' '),
          channelIds: p.versions.map((v) => v.channelId),
          aiAssisted: p.aiAssisted,
        }
      : { title: '', body: '', link: '', hashtags: '', channelIds: [] as string[], aiAssisted: false };
  const [form, setForm] = useState(() => initial(c.post));
  // Reset the form when another post opens or the saved post changes (React's "adjust state on prop change").
  const formKey = c.post ? `${c.post.id}:${c.post.updatedAt}` : `new:${c.id ?? ''}`;
  const [seenKey, setSeenKey] = useState(formKey);
  if (seenKey !== formKey) {
    setSeenKey(formKey);
    setForm(initial(c.post));
  }
  const allowed = can(roles(me), 'post:create');
  const locked = c.post ? !['draft', 'in_review', 'approved', 'failed'].includes(c.post.status) : false;
  if (!c.ready || channels.loading || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  const body = () => ({
    ...(form.title.trim() ? { title: form.title.trim() } : {}),
    body: form.body,
    ...(form.link.trim() ? { link: form.link.trim() } : {}),
    hashtags: form.hashtags
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((x) => (x.startsWith('#') ? x : `#${x}`)),
    mediaIds: c.post?.media.map((m) => m.id) ?? [],
    channelIds: form.channelIds,
    aiAssisted: form.aiAssisted,
  });
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{c.post ? t('editPost') : t('newPost')}</CardTitle>
          {c.post ? (
            <Button variant="outline" size="sm" onClick={() => c.open(null)}>
              {t('startNew')}
            </Button>
          ) : null}
        </div>
        {c.post ? <PostHeader post={c.post} /> : null}
        {c.msg ? (
          <Alert className="mt-2" tone={c.msg.tone}>
            {c.msg.text}
          </Alert>
        ) : null}
        {locked ? (
          <Alert className="mt-2" tone="info">
            {t('lockedWhileScheduled')}
            {c.post?.status === 'scheduled' && allowed ? (
              <Button
                className="ml-2"
                size="sm"
                variant="outline"
                disabled={c.busy}
                onClick={() =>
                  void c.run(
                    () => api<Post>(`/posts/${c.post!.id}/unschedule`, { method: 'POST' }),
                    t('unscheduledOk'),
                  )
                }
              >
                {t('unschedule')}
              </Button>
            ) : null}
          </Alert>
        ) : null}
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void c.run(
              () =>
                c.post
                  ? api<Post>(`/posts/${c.post.id}`, { method: 'PUT', body: body() })
                  : api<Post>('/posts', { method: 'POST', body: body() }),
              t('postSaved'),
            );
          }}
        >
          <Field label={t('title')} htmlFor="mp-title" hint={t('titleHint')}>
            <Input
              id="mp-title"
              maxLength={200}
              disabled={!allowed || locked}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label={t('body')} htmlFor="mp-body" hint={t('charCount', { n: [...form.body].length })}>
            <Textarea
              id="mp-body"
              className="min-h-[140px]"
              required
              maxLength={70000}
              disabled={!allowed || locked}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('link')} htmlFor="mp-link">
              <Input
                id="mp-link"
                type="url"
                placeholder="https://"
                disabled={!allowed || locked}
                value={form.link}
                onChange={(e) => setForm({ ...form, link: e.target.value })}
              />
            </Field>
            <Field label={t('hashtags')} htmlFor="mp-tags">
              <Input
                id="mp-tags"
                placeholder="#DigiSol #Buea"
                disabled={!allowed || locked}
                value={form.hashtags}
                onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
              />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="text-[13px] font-semibold text-ink-soft">{t('publishTo')}</legend>
            {channels.data?.length ? (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {channels.data.map((ch) => (
                  <label key={ch.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      disabled={!allowed || locked}
                      checked={form.channelIds.includes(ch.id)}
                      onCheckedChange={(checked) =>
                        setForm({
                          ...form,
                          channelIds:
                            checked === true
                              ? [...form.channelIds, ch.id]
                              : form.channelIds.filter((x) => x !== ch.id),
                        })
                      }
                    />
                    <span>
                      {PLATFORM_LABEL[ch.platform]} · {ch.name}
                    </span>
                    {ch.health !== 'connected' ? (
                      <Badge tone={statusTone(ch.health)}>{t(`health.${ch.health}` as never)}</Badge>
                    ) : null}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                {t('noChannelsYet')}{' '}
                <Link className="text-info underline" href="/channels/add-channel?from=/compose/master-post">
                  {t('addChannel')}
                </Link>
              </p>
            )}
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              disabled={!allowed || locked}
              checked={form.aiAssisted}
              onCheckedChange={(checked) => setForm({ ...form, aiAssisted: checked === true })}
            />
            {t('aiAssisted')}
          </label>
          {allowed ? (
            <div className="flex gap-2">
              <Button type="submit" disabled={c.busy || locked || !form.body.trim()}>
                {c.post ? t('saveChanges') : t('createDraft')}
              </Button>
              {c.post ? (
                <Button asChild variant="outline">
                  <Link href="/compose/preflight-check">{t('nextPreflight')}</Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <Alert tone="info">{t('readOnlyCompose')}</Alert>
          )}
        </form>
      </Card>
      <Card>
        <CardTitle>{t('recentPosts')}</CardTitle>
        {recent.data?.length ? (
          <ul className="mt-2 flex flex-col divide-y divide-line">
            {recent.data.map((p) => (
              <li key={p.id} className="py-2">
                <Button
                  variant="ghost"
                  className={cn(
                    'h-auto w-full justify-start px-0 py-0.5 text-left font-normal whitespace-normal hover:bg-transparent',
                    p.id === c.id && 'font-semibold text-foreground',
                  )}
                  onClick={() => c.open(p.id)}
                >
                  <span className="line-clamp-2">{p.title ?? p.excerpt}</span>
                </Button>
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <Badge tone={statusTone(p.status)}>{t(`status.${p.status}` as never)}</Badge>
                  <span className="tabular-nums text-xs text-ink-faint">{date(p.runAt ?? p.updatedAt)}</span>
                  {allowed && p.id !== c.id ? (
                    <Button
                      className="ml-auto h-7"
                      size="sm"
                      variant="outline"
                      aria-label={`${t('edit')}: ${p.title ?? p.excerpt}`}
                      onClick={() => c.open(p.id)}
                    >
                      <Pencil aria-hidden />
                      {t('edit')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{t('noPosts')}</p>
        )}
      </Card>
    </div>
  );
}

interface WaList {
  id: string;
  name: string;
  whatsappConsented: number;
}
const WA_LANGUAGES = [
  ['en', 'English'],
  ['en_US', 'English (US)'],
  ['en_GB', 'English (UK)'],
  ['fr', 'Français'],
] as const;

/** A WhatsApp broadcast sends an approved template to the people on a contact list who agreed to WhatsApp. */
function WhatsAppFields({
  v,
  me,
  disabled,
  onSave,
}: {
  v: Version;
  me: Me;
  disabled: boolean;
  onSave: (settings: Record<string, unknown>) => void;
}) {
  const t = useTranslations('pub');
  const s = v.settings as {
    templateName?: string;
    language?: string;
    listId?: string;
    bodyParams?: string[];
  };
  const [form, setForm] = useState({
    templateName: s.templateName ?? '',
    language: s.language ?? 'en',
    listId: s.listId ?? '',
    params: (s.bodyParams ?? []).join('\n'),
  });
  const seesLists = can(roles(me), 'contact:view');
  const lists = useResource<WaList[]>(seesLists ? '/contacts/lists' : null);
  return (
    <form
      method="post"
      className="mt-3 flex flex-col gap-3 border-t border-line pt-3"
      data-testid="whatsapp-fields"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          templateName: form.templateName.trim(),
          language: form.language,
          ...(seesLists ? { listId: form.listId || null } : {}),
          bodyParams: form.params
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
        });
      }}
    >
      <div>
        <b className="text-sm text-foreground">{t('waTitle')}</b>
        <p className="text-xs text-ink-soft">{t('waIntro')}</p>
      </div>
      <Field label={t('waTemplate')} htmlFor={`wa-tpl-${v.id}`} hint={t('waTemplateHint')}>
        <Input
          id={`wa-tpl-${v.id}`}
          required
          maxLength={512}
          disabled={disabled}
          value={form.templateName}
          onChange={(e) => setForm({ ...form, templateName: e.target.value })}
        />
      </Field>
      <Field label={t('waLanguage')} htmlFor={`wa-lang-${v.id}`}>
        <SelectField
          id={`wa-lang-${v.id}`}
          disabled={disabled}
          value={form.language}
          onChange={(e) => setForm({ ...form, language: e.target.value })}
        >
          {WA_LANGUAGES.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </SelectField>
      </Field>
      {lists.error ? <Failed error={lists.error} /> : null}
      {seesLists ? (
        <div>
          <Field label={t('waList')} htmlFor={`wa-list-${v.id}`}>
            <SelectField
              id={`wa-list-${v.id}`}
              required
              disabled={disabled || !lists.data}
              value={form.listId}
              onChange={(e) => setForm({ ...form, listId: e.target.value })}
            >
              <option value="">{t('waChooseList')}</option>
              {(lists.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {t('waListOption', { name: l.name, n: l.whatsappConsented })}
                </option>
              ))}
            </SelectField>
          </Field>
          <Link className="text-xs text-info underline" href="/geo/contact-lists">
            {t('waManageLists')}
          </Link>
        </div>
      ) : (
        <Alert tone="info">{t('waNoAccess')}</Alert>
      )}
      <Field label={t('waParams')} htmlFor={`wa-params-${v.id}`} hint={t('waParamsHint')}>
        <Textarea
          id={`wa-params-${v.id}`}
          className="min-h-[72px]"
          disabled={disabled}
          value={form.params}
          onChange={(e) => setForm({ ...form, params: e.target.value })}
        />
      </Field>
      {disabled ? null : (
        <div>
          <Button type="submit" size="sm">
            {t('waSave')}
          </Button>
        </div>
      )}
    </form>
  );
}

/** Compose › Per-platform Versions: each channel's own text; editing unlinks it from the master. */
export function PlatformVersions({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const c = useComposePost();
  const initial = (p: Post | null) => Object.fromEntries((p?.versions ?? []).map((v) => [v.id, v.body]));
  const [drafts, setDrafts] = useState<Record<string, string>>(() => initial(c.post));
  const key = c.post
    ? `${c.post.id}:${c.post.updatedAt}:${c.post.versions.map((v) => v.body.length).join(',')}`
    : '';
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setDrafts(initial(c.post));
  }
  if (!c.ready || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  if (!c.post) return <NoPost />;
  const post = c.post;
  const allowed = can(roles(me), 'post:create');
  return (
    <div>
      <PostHeader post={post} />
      {c.msg ? (
        <Alert className="mb-3" tone={c.msg.tone}>
          {c.msg.text}
        </Alert>
      ) : null}
      {post.versions.length === 0 ? <Empty>{t('noVersions')}</Empty> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {post.versions.map((v) => (
          <Card key={v.id} data-testid={`version-${v.platform}`}>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>
                {PLATFORM_LABEL[v.platform]} · {v.channelName}
              </CardTitle>
              <Badge tone={statusTone(v.status)}>{t(`status.${v.status}` as never)}</Badge>
              <Badge tone={v.linked ? 'navy' : 'warn'}>{v.linked ? t('linked') : t('unlinked')}</Badge>
            </div>
            <label className="sr-only" htmlFor={`v-${v.id}`}>
              {t('versionText', { platform: PLATFORM_LABEL[v.platform] ?? v.platform })}
            </label>
            <Textarea
              id={`v-${v.id}`}
              className="mt-2 min-h-[140px]"
              disabled={!allowed || v.status === 'published'}
              value={drafts[v.id] ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [v.id]: e.target.value })}
            />
            <p className="mt-1 tabular-nums text-xs text-ink-faint">
              {t('charCount', { n: [...(drafts[v.id] ?? '')].length })}
            </p>
            {allowed && v.status !== 'published' ? (
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  disabled={c.busy || drafts[v.id] === v.body}
                  onClick={() =>
                    void c.run(
                      () =>
                        api<Post>(`/posts/${post.id}/versions/${v.id}`, {
                          method: 'PATCH',
                          body: { body: drafts[v.id] },
                        }),
                      t('versionSaved'),
                    )
                  }
                >
                  {t('save')}
                </Button>
                {!v.linked ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={c.busy}
                    onClick={() =>
                      void c.run(
                        () =>
                          api<Post>(`/posts/${post.id}/versions/${v.id}`, {
                            method: 'PATCH',
                            body: { linked: true },
                          }),
                        t('relinked'),
                      )
                    }
                  >
                    {t('relink')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {v.platform === 'whatsapp' ? (
              <WhatsAppFields
                v={v}
                me={me}
                disabled={!allowed || c.busy || v.status === 'published'}
                onSave={(settings) =>
                  void c.run(
                    () =>
                      api<Post>(`/posts/${post.id}/versions/${v.id}`, {
                        method: 'PATCH',
                        body: { settings },
                      }),
                    t('versionSaved'),
                  )
                }
              />
            ) : null}
            <PlatformFields
              v={v}
              disabled={!allowed || c.busy || v.status === 'published'}
              onSave={(patch) =>
                void c.run(
                  () =>
                    api<Post>(`/posts/${post.id}/versions/${v.id}`, {
                      method: 'PATCH',
                      body: patch,
                    }),
                  t('versionSaved'),
                )
              }
            />
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Compose › Media: upload here or pick from the workspace's clean media. New files are ticked once scanned. */
export function ComposeMedia({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const cs = useTranslations('cs');
  const c = useComposePost();
  const lib = useResource<MediaItem[]>('/media');
  const initial = (p: Post | null) =>
    [...(p?.media ?? [])].sort((a, b) => a.position - b.position).map((m) => m.id);
  const [sel, setSel] = useState<string[]>(() => initial(c.post));
  const key = c.post ? `${c.post.id}:${c.post.updatedAt}` : '';
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setSel(initial(c.post));
  }
  if (!c.ready || lib.loading || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  if (lib.error) return <Failed error={lib.error} />;
  if (!c.post) return <NoPost />;
  const post = c.post;
  const allowed =
    can(roles(me), 'post:create') && ['draft', 'in_review', 'approved', 'failed'].includes(post.status);
  const afterUpload = async (ids: string[]) => {
    try {
      const scanned = await Promise.all(ids.map((id) => waitForScan(id)));
      await lib.reload();
      const ok = scanned.filter((a) => a.usable && (a.kind === 'image' || a.kind === 'video'));
      setSel((s) => [...s, ...ok.map((a) => a.id).filter((id) => !s.includes(id))]);
      const bad = scanned.filter((a) => !ok.includes(a));
      if (bad.length)
        c.setMsg({
          tone: 'bad',
          text: bad
            .map((a) => {
              const why =
                a.scanStatus === 'infected'
                  ? cs('uploadInfected')
                  : a.scanStatus === 'pending'
                    ? cs('uploadedScanning')
                    : cs('uploadNotUsable');
              return `${a.name}: ${why}`;
            })
            .join(' '),
        });
      else if (ok.length) c.setMsg({ tone: 'info', text: t('mediaUploaded', { n: ok.length }) });
    } catch (e) {
      c.setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
    }
  };
  return (
    <div>
      <PostHeader post={post} />
      {c.msg ? (
        <Alert className="mb-3" tone={c.msg.tone}>
          {c.msg.text}
        </Alert>
      ) : null}
      <p className="mb-3 text-sm text-ink-soft">{t('mediaIntro')}</p>
      {allowed && can(roles(me), 'media:upload') ? (
        <div className="mb-3">
          <Uploader
            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
            onDone={(ids) => void afterUpload(ids)}
          />
        </div>
      ) : null}
      {lib.data?.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {lib.data.map((m) => {
            const on = sel.includes(m.id);
            return (
              <li key={m.id}>
                <label
                  className={cn(
                    'block cursor-pointer rounded-[10px] border-2 p-2',
                    on ? 'border-navy' : 'border-line',
                  )}
                >
                  <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-panel">
                    {m.kind === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element -- media come from the tenant's own storage URLs
                      <img
                        src={m.url}
                        alt={m.altText ?? ''}
                        className="max-h-full max-w-full object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <span className="tabular-nums text-xs text-ink-soft">
                        {t('videoSeconds', { n: Math.round((m.durationMs ?? 0) / 1000) })}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    <Checkbox
                      disabled={!allowed}
                      checked={on}
                      onCheckedChange={(checked) =>
                        setSel(checked === true ? [...sel, m.id] : sel.filter((x) => x !== m.id))
                      }
                    />
                    <span className="line-clamp-2">{m.altText ?? m.mime}</span>
                  </div>
                  {on ? (
                    <span className="mt-1 block tabular-nums text-xs text-foreground">
                      #{sel.indexOf(m.id) + 1}
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>{t('noMedia')}</Empty>
      )}
      {allowed ? (
        <Button
          className="mt-3"
          disabled={c.busy}
          onClick={() =>
            void c.run(
              () =>
                api<Post>(`/posts/${post.id}`, {
                  method: 'PUT',
                  body: {
                    ...(post.title ? { title: post.title } : {}),
                    body: post.body,
                    ...(post.link ? { link: post.link } : {}),
                    hashtags: post.hashtags,
                    mediaIds: sel,
                    channelIds: post.versions.map((v) => v.channelId),
                    aiAssisted: post.aiAssisted,
                  },
                }),
              t('mediaSaved'),
            )
          }
        >
          {t('saveMedia')}
        </Button>
      ) : null}
    </div>
  );
}

/** Compose › Preflight Check: every rule result per channel, with one-click fixes. */
export function PreflightCheck({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const locale = useLocale();
  const c = useComposePost();
  if (!c.ready || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  if (!c.post) return <NoPost />;
  const post = c.post;
  const allowed = can(roles(me), 'post:create');
  const all = post.versions.flatMap((v) => v.issues);
  const blockers = all.filter((i) => i.severity === 'blocker').length;
  return (
    <div>
      <PostHeader post={post} />
      {c.msg ? (
        <Alert className="mb-3" tone={c.msg.tone}>
          {c.msg.text}
        </Alert>
      ) : null}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Alert tone={blockers ? 'bad' : 'ok'} className="flex-1">
          {blockers ? t('preflightBlocked', { n: blockers }) : t('preflightOk')}
        </Alert>
        <Button
          variant="outline"
          disabled={c.busy}
          onClick={() =>
            void c.run(
              async () => (
                await api(`/posts/${post.id}/preflight`, { method: 'POST', body: {} }),
                api<Post>(`/posts/${post.id}`)
              ),
              t('preflightRan'),
            )
          }
        >
          {t('runAgain')}
        </Button>
      </div>
      <div className="flex flex-col gap-3">
        {post.versions.map((v) => (
          <Card key={v.id} data-testid={`preflight-${v.platform}`}>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>
                {PLATFORM_LABEL[v.platform]} · {v.channelName}
              </CardTitle>
              <Badge tone={statusTone(v.status)}>{t(`status.${v.status}` as never)}</Badge>
            </div>
            {v.issues.length ? (
              <ul className="mt-2 flex flex-col gap-2">
                {v.issues.map((i, n) => (
                  <li key={`${i.code}-${n}`} className="flex flex-wrap items-start gap-2 text-sm">
                    <Badge
                      tone={i.severity === 'blocker' ? 'bad' : i.severity === 'warning' ? 'warn' : 'info'}
                    >
                      {t(`severity.${i.severity}` as never)}
                    </Badge>
                    <span className="min-w-0 flex-1">{issueText(i, locale)}</span>
                    {i.fix && allowed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={c.busy}
                        onClick={() =>
                          void c.run(
                            () =>
                              api<Post>(`/posts/${post.id}/versions/${v.id}/fix`, {
                                method: 'POST',
                                body: { fix: i.fix!.id },
                              }),
                            t('fixApplied'),
                          )
                        }
                      >
                        {t(`fix.${i.fix.id as FixId}` as never)}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ok">{t('noIssues')}</p>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Compose › Preview: how each version reads on its platform (text, media, link), before it goes out. */
export function ComposePreview() {
  const t = useTranslations('pub');
  const c = useComposePost();
  const media = useMemo(() => new Map((c.post?.media ?? []).map((m) => [m.id, m])), [c.post]);
  if (!c.ready || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  if (!c.post) return <NoPost />;
  const post = c.post;
  return (
    <div>
      <PostHeader post={post} />
      <p className="mb-3 text-sm text-ink-soft">{t('previewIntro')}</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {post.versions.map((v) => {
          const items = (
            v.media.length
              ? v.media.map((id) => media.get(id)).filter((m): m is NonNullable<typeof m> => !!m)
              : post.media
          ).slice(0, 4);
          return (
            <Card key={v.id} className="p-0" data-testid={`preview-${v.platform}`}>
              <div className="border-b border-line px-3 py-2 text-xs font-semibold text-ink-soft">
                {PLATFORM_LABEL[v.platform]} · {v.channelName}
              </div>
              <div className="px-3 py-2">
                {v.title ? <p className="font-semibold text-ink">{v.title}</p> : null}
                <p className="whitespace-pre-wrap break-words text-sm text-ink">{v.body}</p>
                {v.link ? <p className="mt-1 truncate font-mono text-xs text-info">{v.link}</p> : null}
              </div>
              {items.length ? (
                <div className={cn('grid gap-0.5', items.length > 1 && 'grid-cols-2')}>
                  {items.map((m) =>
                    m.kind === 'image' ? (
                      // eslint-disable-next-line @next/next/no-img-element -- tenant media URLs
                      <img
                        key={m.id}
                        src={m.url}
                        alt={v.alt[m.id] ?? m.altText ?? ''}
                        className="aspect-square w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        key={m.id}
                        className="flex aspect-square items-center justify-center bg-panel tabular-nums text-xs text-ink-soft"
                      >
                        {t('videoSeconds', { n: Math.round((m.durationMs ?? 0) / 1000) })}
                      </div>
                    ),
                  )}
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

const toLocalInput = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Compose › Schedule & Publish: schedule or publish now, live per-channel status, Fix & retry, held attempts. */
export function SchedulePublish({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const te = useTranslations('eng');
  const date = useDate();
  const c = useComposePost();
  // Only rendered after hydration (the screen shows Loading until then), so the device clock is safe to use.
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 60 * 60_000)));
  const [heldUrl, setHeldUrl] = useState<Record<string, string>>({});
  if (!c.ready || (c.id && !c.post && !c.error)) return <Loading />;
  if (c.error) return <Failed error={c.error} />;
  if (!c.post) return <NoPost />;
  const post = c.post;
  const allowed = can(roles(me), 'post:publish');
  const editable = ['draft', 'in_review', 'approved', 'failed'].includes(post.status);
  const blockers = post.versions.some((v) => v.issues.some((i) => i.severity === 'blocker'));
  const sched = (runAt?: string) =>
    c.run(
      () =>
        api<Post>(`/posts/${post.id}/schedule`, {
          method: 'POST',
          body: runAt ? { runAt: new Date(runAt).toISOString(), timezone: 'Africa/Douala' } : {},
        }),
      runAt ? t('scheduledOk') : t('publishingNow'),
    );
  const held = (v: Version) => v.lastError?.code === 'needs_confirmation';
  return (
    <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
      <Card>
        <CardTitle>{t('whenToPublish')}</CardTitle>
        <PostHeader post={post} />
        {c.msg ? (
          <Alert className="mb-2" tone={c.msg.tone}>
            {c.msg.text}
          </Alert>
        ) : null}
        {c.approval ? (
          <Alert tone="warn" className="mb-2">
            <p>{c.approval === 'pending' ? t('approvalPending') : t('approvalNeeded')}</p>
            {c.approval === 'required' ? (
              <Button
                size="sm"
                type="button"
                className="mt-2"
                disabled={c.busy}
                onClick={() =>
                  void c
                    .run(
                      () =>
                        api<unknown>(`/posts/${post.id}/approval`, { method: 'POST', body: {} }).then(
                          () => {},
                        ),
                      te('sentForApproval'),
                    )
                    .then((ok) => (ok ? c.reload() : undefined))
                }
              >
                {te('sendForApproval')}
              </Button>
            ) : null}
          </Alert>
        ) : null}
        {post.runAt && post.status === 'scheduled' ? (
          <p className="mb-2 text-sm">{t('scheduledFor', { when: date(post.runAt) })}</p>
        ) : null}
        {blockers && editable ? (
          <Alert tone="bad" className="mb-2">
            {t('fixBlockersFirst')}{' '}
            <Link className="underline" href="/compose/preflight-check">
              {t('openPreflight')}
            </Link>
          </Alert>
        ) : null}
        {!allowed ? (
          <Alert tone="info">{t('needPublishPermission')}</Alert>
        ) : editable ? (
          <form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void sched(when);
            }}
          >
            <Field label={t('dateTime')} htmlFor="sp-when" hint={t('timezoneHint')}>
              <Input
                id="sp-when"
                type="datetime-local"
                required
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={c.busy || blockers || post.versions.length === 0}>
                {t('schedule')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={c.busy || blockers || post.versions.length === 0}
                onClick={() => void sched()}
              >
                {t('publishNow')}
              </Button>
            </div>
          </form>
        ) : post.status === 'scheduled' ? (
          <Button
            variant="outline"
            disabled={c.busy}
            onClick={() =>
              void c.run(
                () => api<Post>(`/posts/${post.id}/unschedule`, { method: 'POST' }),
                t('unscheduledOk'),
              )
            }
          >
            {t('unschedule')}
          </Button>
        ) : null}
      </Card>
      <Card>
        <CardTitle>{t('deliveryByChannel')}</CardTitle>
        <ul className="mt-2 flex flex-col divide-y divide-line" aria-live="polite">
          {post.versions.map((v) => (
            <li key={v.id} className="flex flex-col gap-1 py-2" data-testid={`delivery-${v.platform}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>
                  {PLATFORM_LABEL[v.platform]} · {v.channelName}
                </b>
                <Badge tone={statusTone(held(v) ? 'held' : v.status)}>
                  {held(v) ? t('status.held') : t(`status.${v.status}` as never)}
                </Badge>
                {v.job && v.status !== 'published' && v.job.attempt > 0 ? (
                  <span className="tabular-nums text-xs text-ink-faint">
                    {t('attempt', { n: v.job.attempt })}
                  </span>
                ) : null}
                {v.externalUrl ? (
                  <a
                    className="text-xs text-info underline"
                    href={v.externalUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {t('viewPost')}
                  </a>
                ) : null}
              </div>
              {v.lastError && v.status !== 'published' ? <ErrorText error={v.lastError} /> : null}
              {allowed && v.status === 'failed' && held(v) ? (
                <form
                  method="post"
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const url = heldUrl[v.id];
                    void c.run(
                      () =>
                        api<Post>(`/posts/${post.id}/versions/${v.id}/resolve`, {
                          method: 'POST',
                          body: { wentOut: true, ...(url ? { url } : {}) },
                        }),
                      t('confirmedPublished'),
                    );
                  }}
                >
                  <Field label={t('postUrlOptional')} htmlFor={`held-${v.id}`}>
                    <Input
                      id={`held-${v.id}`}
                      type="url"
                      placeholder="https://"
                      value={heldUrl[v.id] ?? ''}
                      onChange={(e) => setHeldUrl({ ...heldUrl, [v.id]: e.target.value })}
                    />
                  </Field>
                  <Button size="sm" type="submit" disabled={c.busy}>
                    {t('itWentOut')}
                  </Button>
                  <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    disabled={c.busy}
                    onClick={() =>
                      void c.run(
                        () =>
                          api<Post>(`/posts/${post.id}/versions/${v.id}/resolve`, {
                            method: 'POST',
                            body: { wentOut: false },
                          }),
                        t('retrying'),
                      )
                    }
                  >
                    {t('notThereRetry')}
                  </Button>
                </form>
              ) : allowed && v.status === 'failed' ? (
                <div className="flex gap-2">
                  <Button size="sm" asChild variant="outline">
                    <Link href="/compose/per-platform-versions">{t('fixText')}</Link>
                  </Button>
                  <Button
                    size="sm"
                    disabled={c.busy}
                    onClick={() =>
                      void c.run(
                        () => api<Post>(`/posts/${post.id}/versions/${v.id}/retry`, { method: 'POST' }),
                        t('retrying'),
                      )
                    }
                  >
                    {t('retryNow')}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
