'use client';
/**
 * Security & Audit (3.6): sign-in activity, bot and threat events, organisation API keys, and data export and
 * deletion requests under Cameroon Law 2024/017 (export within 30 days; organisation deletion after a 7-day
 * cooling-off; a certificate with a SHA-256 fingerprint for every deletion).
 */
import { ShieldBan, Globe, TriangleAlert } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Me, Workspace } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { confirmAction } from '@/components/ui/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field } from '@/components/ui/label';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, useAction } from '../engage/shared';
import { AdmBadge, CheckGroup, SecretOnce, statusTone } from './shared';

const effectiveRoles = (me: Me) => (me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles);

// ── Login Activity ─────────────────────────────────────────────────────────────────────────────────────────

interface Login {
  id: string;
  action: string;
  ok: boolean;
  person: string | null;
  email: string | null;
  method: string | null;
  ip: string | null;
  device: string | null;
  createdAt: string;
}

export function LoginActivity() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const [result, setResult] = useState<'all' | 'ok' | 'failed'>('all');
  const { data, error, loading } = useResource<Login[]>(`/security/logins?limit=100&result=${result}`);
  const failed = (data ?? []).filter((x) => !x.ok).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('loginsIntro')}</p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('show')} htmlFor="login-result">
          <SelectField
            id="login-result"
            value={result}
            onChange={(e) => setResult(e.target.value as typeof result)}
          >
            <option value="all">{t('allSignIns')}</option>
            <option value="ok">{t('successfulOnly')}</option>
            <option value="failed">{t('failedOnly')}</option>
          </SelectField>
        </Field>
        {data && result === 'all' ? (
          <p className="pb-2 text-sm text-ink-soft">{t('failedCount', { n: failed, total: data.length })}</p>
        ) : null}
      </div>
      {loading && !data ? (
        <Loading as="table" />
      ) : error ? (
        <Failed error={error} />
      ) : !data?.length ? (
        <Empty>{t('noLogins')}</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('when')}</TableHead>
              <TableHead>{t('result')}</TableHead>
              <TableHead>{t('person')}</TableHead>
              <TableHead>{t('method')}</TableHead>
              <TableHead>{t('ipAddress')}</TableHead>
              <TableHead>{t('device')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap">{fmt(r.createdAt)}</TableCell>
                <TableCell>
                  <Badge tone={r.ok ? 'ok' : 'bad'}>
                    {t.has(`ev.${r.action}` as never) ? t(`ev.${r.action}` as never) : r.action}
                  </Badge>
                </TableCell>
                <TableCell>
                  {r.person ?? '·'}
                  {r.email ? <span className="block text-xs text-ink-soft">{r.email}</span> : null}
                </TableCell>
                <TableCell className="text-xs">
                  {r.method
                    ? t.has(`mfa.${r.method}` as never)
                      ? t(`mfa.${r.method}` as never)
                      : r.method
                    : '·'}
                </TableCell>
                <TableCell className="font-mono text-xs">{r.ip ?? '·'}</TableCell>
                <TableCell className="max-w-[18rem] truncate text-xs" title={r.device ?? ''}>
                  {r.device ?? t('unknownDevice')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

// ── Bot & Threat Events ────────────────────────────────────────────────────────────────────────────────────

interface Threat {
  id: string;
  kind: string;
  ip: string | null;
  path: string | null;
  actorId: string | null;
  count: number;
  createdAt: string;
}

export function BotThreatEvents() {
  const t = useTranslations('adm');
  const fmt = useDate();
  const { data, error, loading } = useResource<Threat[]>('/security/threats?limit=100');
  const [only, setOnly] = useState('');
  const kinds = new Map<string, number>();
  for (const r of data ?? []) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + r.count);
  const ips = new Set((data ?? []).map((r) => r.ip).filter(Boolean)).size;
  const top = [...kinds.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const reason = (kind: string) => (t.has(`threat.${kind}` as never) ? t(`threat.${kind}` as never) : kind);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('threatsIntro')}</p>
      {loading && !data ? (
        <Loading as="dashboard" />
      ) : error ? (
        <Failed error={error} />
      ) : !data?.length ? (
        <Empty>{t('noThreats')}</Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Kpi
              icon={ShieldBan}
              label={t('refusals')}
              value={[...kinds.values()].reduce((a, b) => a + b, 0)}
              onClick={() => setOnly('')}
              active={!only}
              target="threats"
            />
            <Kpi icon={Globe} label={t('addresses')} value={ips} href="#threats" />
            <Kpi
              icon={TriangleAlert}
              label={t('topReason')}
              value={top ? reason(top) : '·'}
              onClick={() => setOnly(only ? '' : (top ?? ''))}
              active={!!only}
              target="threats"
            />
          </div>
          <Table id="threats">
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('reason')}</TableHead>
                <TableHead>{t('ipAddress')}</TableHead>
                <TableHead>{t('path')}</TableHead>
                <TableHead>{t('times')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data
                .filter((r) => !only || r.kind === only)
                .map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{fmt(r.createdAt)}</TableCell>
                    <TableCell>
                      <Badge tone={r.kind === 'rate_limited' ? 'warn' : 'bad'}>{reason(r.kind)}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.ip ?? '·'}</TableCell>
                    <TableCell className="font-mono text-xs">{r.path ?? '·'}</TableCell>
                    <TableCell className="tabular-nums">{r.count}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          <p className="text-xs text-ink-faint">{t('threatsEdge')}</p>
        </>
      )}
    </div>
  );
}

// ── API Keys ───────────────────────────────────────────────────────────────────────────────────────────────

export interface Key {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  workspaceId: string | null;
  lastUsedAt: string | null;
  lastUsedIp: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}
interface NewKey extends Key {
  secret: string;
}

/** Shared by organisation keys (Security › API Keys) and personal tokens (Settings › Developer API). */
export function KeyManager({ kind, me }: { kind: 'org' | 'personal'; me: Me }) {
  const t = useTranslations('adm');
  const fmt = useDate();
  const base = kind === 'org' ? '/security/api-keys' : '/me/tokens';
  const keys = useResource<Key[]>(base);
  const scopes = useResource<string[]>('/security/scopes');
  const workspaces = useResource<Workspace[]>(kind === 'org' ? '/workspaces' : null);
  const act = useAction();
  const [form, setForm] = useState({
    name: '',
    scopes: [] as string[],
    workspaceId: '',
    expiresInDays: kind === 'org' ? '' : '90',
  });
  const [secret, setSecret] = useState<string | null>(null);
  const live = (keys.data ?? []).filter((k) => !k.revokedAt);
  const create = async () => {
    const body = {
      name: form.name,
      scopes: form.scopes,
      ...(form.workspaceId ? { workspaceId: form.workspaceId } : {}),
      ...(form.expiresInDays ? { expiresInDays: Number(form.expiresInDays) } : {}),
    };
    const r = await act.run<NewKey>(base, { method: 'POST', body });
    if (r) {
      setSecret(r.secret);
      setForm({ ...form, name: '', scopes: [] });
      await keys.reload();
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">{kind === 'org' ? t('keysIntro') : t('tokensIntro')}</p>
        {secret ? (
          <SecretOnce
            label={kind === 'org' ? t('newKey') : t('newToken')}
            secret={secret}
            onDone={() => setSecret(null)}
          />
        ) : null}
        {keys.loading && !keys.data ? (
          <Loading as="table" />
        ) : keys.error ? (
          <Failed error={keys.error} />
        ) : !live.length ? (
          <Empty>{kind === 'org' ? t('noKeys') : t('noTokens')}</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('name')}</TableHead>
                <TableHead>{t('key')}</TableHead>
                <TableHead>{t('scopes')}</TableHead>
                <TableHead>{t('lastUsed')}</TableHead>
                <TableHead>{t('expires')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {live.map((k) => (
                <TableRow key={k.id}>
                  <TableCell className="font-medium">{k.name}</TableCell>
                  <TableCell className="tabular-nums text-xs">{k.prefix}…</TableCell>
                  <TableCell className="text-xs">
                    <span className="font-mono">{k.scopes.join(', ')}</span>
                    {k.workspaceId ? (
                      <span className="block text-ink-soft">
                        {t('onlyWorkspace', {
                          name:
                            workspaces.data?.find((w) => w.id === k.workspaceId)?.name ??
                            k.workspaceId.slice(0, 8),
                        })}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {fmt(k.lastUsedAt)}
                    {k.lastUsedIp ? (
                      <span className="block font-mono text-ink-soft">{k.lastUsedIp}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {k.expiresAt ? fmt(k.expiresAt) : t('noExpiry')}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`${t('revoke')} ${k.name}`}
                      disabled={act.busy}
                      onClick={async () => {
                        if (!(await confirmAction(t('confirmRevoke', { name: k.name })))) return;
                        if ((await act.run(`${base}/${k.id}`, { method: 'DELETE' }, t('revoked'))) !== null)
                          await keys.reload();
                      }}
                    >
                      {t('revoke')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ActionResult error={act.error} />
      </div>
      <Card>
        <CardTitle>{kind === 'org' ? t('createKey') : t('createToken')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <Field label={t('name')} htmlFor={`${kind}-name`} hint={t('keyNameHint')}>
            <Input
              id={`${kind}-name`}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              minLength={2}
              maxLength={80}
            />
          </Field>
          {kind === 'org' ? (
            <Field label={t('workspace')} htmlFor="org-ws">
              <SelectField
                id="org-ws"
                value={form.workspaceId}
                onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
              >
                <option value="">{t('allWorkspaces')}</option>
                {(workspaces.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
            </Field>
          ) : null}
          <Field label={t('expiresIn')} htmlFor={`${kind}-exp`}>
            <SelectField
              id={`${kind}-exp`}
              value={form.expiresInDays}
              onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })}
            >
              {kind === 'org' ? <option value="">{t('noExpiry')}</option> : null}
              {['30', '90', '180', '365'].map((d) => (
                <option key={d} value={d}>
                  {t('days', { n: Number(d) })}
                </option>
              ))}
            </SelectField>
          </Field>
          {scopes.data ? (
            <CheckGroup
              legend={t('scopes')}
              idPrefix={`${kind}-scope`}
              options={scopes.data}
              value={form.scopes}
              onChange={(v) => setForm({ ...form, scopes: v })}
            />
          ) : (
            <Loading />
          )}
          <p className="text-xs text-ink-faint">{kind === 'org' ? t('keyScopeNote') : t('tokenScopeNote')}</p>
          <Button
            className="ml-auto"
            type="submit"
            disabled={act.busy || !form.scopes.length || form.name.trim().length < 2}
          >
            {kind === 'org' ? t('createKey') : t('createToken')}
          </Button>
          {me.impersonation ? <Alert tone="warn">{t('readOnlyView')}</Alert> : null}
        </form>
      </Card>
    </div>
  );
}

export function ApiKeys({ me }: { me: Me }) {
  const t = useTranslations('adm');
  if (!can(effectiveRoles(me), 'apikey:manage')) return <Alert tone="info">{t('needsPermission')}</Alert>;
  return <KeyManager kind="org" me={me} />;
}

// ── Data Export & Deletion ─────────────────────────────────────────────────────────────────────────────────

interface DataRequest {
  id: string;
  kind: 'export' | 'deletion';
  subjectType: 'user' | 'contact' | 'tenant';
  subjectLabel: string;
  status: string;
  reason: string;
  dueAt: string;
  notBefore: string | null;
  resultExpiresAt: string | null;
  certificateSha256: string | null;
  hasCertificate: boolean;
  hasDownload: boolean;
  error: string | null;
  completedAt: string | null;
  createdAt: string;
}
interface Member {
  userId: string;
  name: string;
  email: string;
}
interface List {
  id: string;
  name: string;
}
interface Contact {
  id: string;
  name: string | null;
  phone: string | null;
}

export function DataExportDeletion({ me }: { me: Me }) {
  const t = useTranslations('adm');
  const fmt = useDate();
  const roles = effectiveRoles(me);
  const allowed = can(roles, 'data:export');
  const owner = roles.includes('tenant_owner');
  const requests = useResource<DataRequest[]>(allowed ? '/data-requests' : null);
  const members = useResource<Member[]>(allowed ? '/members' : null);
  const lists = useResource<List[]>(allowed ? '/contacts/lists' : null);
  const act = useAction();
  const [f, setF] = useState({
    kind: 'export' as 'export' | 'deletion',
    subjectType: 'tenant' as 'tenant' | 'user' | 'contact',
    subjectId: '',
    listId: '',
    reason: '',
    confirmName: '',
  });
  const contacts = useResource<Contact[]>(
    f.subjectType === 'contact' && f.listId ? `/contacts/lists/${f.listId}/members` : null,
  );
  const orgName = me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? '';
  const platformOwner = me.tenants.find((x) => x.id === me.activeTenantId)?.isPlatformOwner ?? false;
  if (!allowed) return <Alert tone="info">{t('needsPermission')}</Alert>;

  const submit = async () => {
    const body = {
      kind: f.kind,
      subjectType: f.subjectType,
      ...(f.subjectType !== 'tenant' ? { subjectId: f.subjectId } : {}),
      reason: f.reason,
      ...(f.kind === 'deletion' && f.subjectType === 'tenant' ? { confirmName: f.confirmName } : {}),
    };
    if (
      await act.run(
        '/data-requests',
        { method: 'POST', body },
        f.kind === 'export' ? t('exportQueued') : t('deletionQueued'),
      )
    ) {
      setF({ ...f, subjectId: '', reason: '', confirmName: '' });
      await requests.reload();
    }
  };
  const download = async (id: string, file: 'export' | 'certificate') => {
    const r = await act.run<{ url: string }>(`/data-requests/${id}/${file}`, { method: 'GET' });
    if (r) window.location.assign(r.url);
  };
  const orgDeletion = f.kind === 'deletion' && f.subjectType === 'tenant';
  const canSubmit =
    !act.busy &&
    (f.subjectType === 'tenant' || f.subjectId) &&
    (!orgDeletion || (owner && !platformOwner && f.confirmName.trim() === orgName));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_24rem]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-soft">{t('dataIntro')}</p>
        {requests.loading && !requests.data ? (
          <Loading as="table" />
        ) : requests.error ? (
          <Failed error={requests.error} />
        ) : !requests.data?.length ? (
          <Empty>{t('noRequests')}</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('requested')}</TableHead>
                <TableHead>{t('request')}</TableHead>
                <TableHead>{t('subject')}</TableHead>
                <TableHead>{t('status')}</TableHead>
                <TableHead>{t('dueBy')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-xs">{fmt(r.createdAt)}</TableCell>
                  <TableCell>{t(`dr.${r.kind}`)}</TableCell>
                  <TableCell>
                    <span className="block text-xs text-ink-soft">{t(`subj.${r.subjectType}`)}</span>
                    {r.subjectLabel}
                  </TableCell>
                  <TableCell>
                    <AdmBadge value={r.status} tone={statusTone(r.status)} />
                    {r.status === 'cooling_off' && r.notBefore ? (
                      <span className="block text-xs text-ink-soft">
                        {t('startsAfter', { when: fmt(r.notBefore) })}
                      </span>
                    ) : null}
                    {r.error ? <span className="block text-xs text-bad">{r.error}</span> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {r.completedAt ? fmt(r.completedAt) : fmt(r.dueAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {r.hasDownload ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void download(r.id, 'export')}
                          aria-label={`${t('download')} ${r.subjectLabel}`}
                        >
                          {t('download')}
                        </Button>
                      ) : null}
                      {r.hasCertificate ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void download(r.id, 'certificate')}
                          aria-label={`${t('certificate')} ${r.subjectLabel}`}
                        >
                          {t('certificate')}
                        </Button>
                      ) : null}
                      {['pending', 'cooling_off'].includes(r.status) ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`${t('cancel')} ${r.subjectLabel}`}
                          onClick={async () => {
                            if (
                              await act.run(
                                `/data-requests/${r.id}/cancel`,
                                { method: 'POST' },
                                t('cancelled'),
                              )
                            )
                              await requests.reload();
                          }}
                        >
                          {t('cancel')}
                        </Button>
                      ) : null}
                    </div>
                    {r.certificateSha256 ? (
                      <span
                        className="mt-1 block max-w-[14rem] truncate tabular-nums text-xs text-ink-faint"
                        title={r.certificateSha256}
                      >
                        SHA-256 {r.certificateSha256}
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ActionResult error={act.error} />
      </div>
      <Card>
        <CardTitle>{t('newRequest')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field label={t('request')} htmlFor="dr-kind">
            <SelectField
              id="dr-kind"
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value as typeof f.kind })}
            >
              <option value="export">{t('dr.export')}</option>
              <option value="deletion">{t('dr.deletion')}</option>
            </SelectField>
          </Field>
          <Field label={t('subject')} htmlFor="dr-subject">
            <SelectField
              id="dr-subject"
              value={f.subjectType}
              onChange={(e) =>
                setF({ ...f, subjectType: e.target.value as typeof f.subjectType, subjectId: '' })
              }
            >
              <option value="tenant">{t('subj.tenant')}</option>
              <option value="user">{t('subj.user')}</option>
              <option value="contact">{t('subj.contact')}</option>
            </SelectField>
          </Field>
          {f.subjectType === 'user' ? (
            <Field label={t('subj.user')} htmlFor="dr-user">
              <SelectField
                id="dr-user"
                value={f.subjectId}
                onChange={(e) => setF({ ...f, subjectId: e.target.value })}
              >
                <option value="">{t('choose')}</option>
                {[...new Map((members.data ?? []).map((m) => [m.userId, m])).values()].map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} · {m.email}
                  </option>
                ))}
              </SelectField>
            </Field>
          ) : null}
          {f.subjectType === 'contact' ? (
            <>
              <Field label={t('contactList')} htmlFor="dr-list">
                <SelectField
                  id="dr-list"
                  value={f.listId}
                  onChange={(e) => setF({ ...f, listId: e.target.value, subjectId: '' })}
                >
                  <option value="">{t('choose')}</option>
                  {(lists.data ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label={t('subj.contact')} htmlFor="dr-contact">
                <SelectField
                  id="dr-contact"
                  value={f.subjectId}
                  onChange={(e) => setF({ ...f, subjectId: e.target.value })}
                  disabled={!f.listId}
                >
                  <option value="">{t('choose')}</option>
                  {(contacts.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {[c.name, c.phone].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </SelectField>
              </Field>
            </>
          ) : null}
          <Field label={t('reasonOptional')} htmlFor="dr-reason">
            <Input
              id="dr-reason"
              value={f.reason}
              maxLength={500}
              onChange={(e) => setF({ ...f, reason: e.target.value })}
            />
          </Field>
          {f.kind === 'deletion' ? (
            <Alert tone="warn">
              {f.subjectType === 'tenant'
                ? t('orgDeletionNote')
                : f.subjectType === 'user'
                  ? t('userDeletionNote')
                  : t('contactDeletionNote')}
            </Alert>
          ) : (
            <p className="text-xs text-ink-faint">{t('exportNote')}</p>
          )}
          {orgDeletion ? (
            platformOwner ? (
              <Alert tone="info">{t('platformOwnerNoDelete')}</Alert>
            ) : !owner ? (
              <Alert tone="info">{t('ownerOnly')}</Alert>
            ) : (
              <Field label={t('typeOrgName', { name: orgName })} htmlFor="dr-confirm">
                <Input
                  id="dr-confirm"
                  value={f.confirmName}
                  autoComplete="off"
                  onChange={(e) => setF({ ...f, confirmName: e.target.value })}
                />
              </Field>
            )
          ) : null}
          <Button
            type="submit"
            variant={f.kind === 'deletion' ? 'destructive' : 'default'}
            disabled={!canSubmit}
          >
            {f.kind === 'deletion' ? t('requestDeletion') : t('requestExport')}
          </Button>
        </form>
      </Card>
    </div>
  );
}

/** The API base shown in examples on the Developer API tab. */
export const apiBase = () => (typeof window !== 'undefined' ? `${window.location.origin}/api` : '/api');
