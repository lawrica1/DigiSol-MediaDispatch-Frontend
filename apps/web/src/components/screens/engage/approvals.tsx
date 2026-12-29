'use client';
/** Approvals & Workflow (3.4): my approvals, workflows, client review links, comments and versions, audit trail. */
import { can, ROLES } from '@md/core';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { Link } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import { PLATFORM_LABEL, useLiveStatus, type PostSummary } from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/input';
import { Field, Label } from '@/components/ui/label';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from '../states';
import { useResource } from '../use-resource';
import { ActionResult, PLATFORMS, useAction, useSelected } from './shared';

interface Step {
  id: string;
  position: number;
  role: string | null;
  userId: string | null;
  userName: string | null;
  guest: boolean;
  guestEmail: string | null;
  guestName: string | null;
  linkExpiresAt: string | null;
  decision: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  comment: string | null;
}
interface Approval {
  id: string;
  postId: string;
  postTitle: string;
  postStatus: string;
  status: string;
  currentStep: number;
  stale: boolean;
  dueAt: string | null;
  overdue: boolean;
  requestedBy: string | null;
  requestedByName: string | null;
  createdAt: string;
  canDecide: boolean;
  steps: Step[];
}
interface Workflow {
  id: string;
  name: string;
  steps: { role?: string; userId?: string; guest?: boolean; label?: string }[];
  appliesTo: { scope: 'all' | 'platforms' | 'campaign'; platforms?: string[]; dueHours?: number };
  active: boolean;
}

const decisionTone = (d: string | null) =>
  d === 'approved' ? 'ok' : d === 'rejected' ? 'bad' : d === 'changes_requested' ? 'warn' : 'navy';
const REVIEWER_ROLES = ROLES.filter((r) => r !== 'super_admin');

function StepList({ a }: { a: Approval }) {
  const t = useTranslations('eng');
  const tr = useTranslations('roles');
  return (
    <ol className="mt-2 flex flex-wrap gap-2 text-xs">
      {a.steps.map((s) => (
        <li
          key={s.id}
          className={`rounded border px-2 py-1 ${s.position === a.currentStep && a.status === 'pending' ? 'border-navy' : 'border-line'}`}
        >
          <span className="font-mono text-ink-faint">{s.position + 1}.</span>{' '}
          {s.guest
            ? t('guestStep', { name: s.guestName ?? s.guestEmail ?? '' })
            : (s.userName ?? (s.role ? tr(s.role as never) : '–'))}{' '}
          <Badge tone={decisionTone(s.decision)}>
            {s.decision ? t(`decision.${s.decision}` as never) : t('waiting')}
          </Badge>
          {s.decidedByName ? <span className="text-ink-soft"> · {s.decidedByName}</span> : null}
          {s.comment ? <p className="mt-0.5 italic text-ink-soft">“{s.comment}”</p> : null}
        </li>
      ))}
    </ol>
  );
}

/** Approvals › My Approvals: what waits for me (or everything), with decide, cancel and send-for-approval. */
export function MyApprovals({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
  const date = useDate();
  const [mine, setMine] = useState(true);
  const [status, setStatus] = useState('pending');
  const r = useResource<Approval[]>(
    `/approvals?${mine ? 'mine=true&' : ''}${status ? `status=${status}` : ''}`,
  );
  const drafts = useResource<PostSummary[]>(
    can(me.roles, 'post:submit') || can(me.roles, 'post:create') ? '/posts?status=draft&limit=50' : null,
  );
  const wfs = useResource<Workflow[]>('/workflows');
  const a = useAction();
  const [comment, setComment] = useState<Record<string, string>>({});
  const [send, setSend] = useState({ postId: '', workflowId: '', note: '' });
  const { reload } = r;
  useLiveStatus(
    useCallback(() => void reload(), [reload]),
    ['approval.updated', 'post.updated'],
  );
  const decide = async (ap: Approval, decision: string) => {
    if (
      await a.run(
        `/approvals/${ap.id}/decision`,
        { method: 'POST', body: { decision, ...(comment[ap.id] ? { comment: comment[ap.id] } : {}) } },
        t(`decided.${decision}` as never),
      )
    )
      await r.reload();
  };
  return (
    <div className="flex flex-col gap-3">
      {drafts.data ? (
        <Card>
          <CardTitle>{t('sendForApproval')}</CardTitle>
          <form
            method="post"
            className="mt-2 grid gap-3 md:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const body = {
                ...(send.workflowId ? { workflowId: send.workflowId } : {}),
                ...(send.note ? { note: send.note } : {}),
              };
              if (
                await a.run(`/posts/${send.postId}/approval`, { method: 'POST', body }, t('sentForApproval'))
              ) {
                setSend({ postId: '', workflowId: '', note: '' });
                await Promise.all([r.reload(), drafts.reload()]);
              }
            }}
          >
            <Field label={t('post')} htmlFor="sa-post">
              <Select
                id="sa-post"
                required
                value={send.postId}
                onChange={(e) => setSend({ ...send, postId: e.target.value })}
              >
                <option value="">{t('choosePost')}</option>
                {drafts.data.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title ?? p.excerpt}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('workflow')} htmlFor="sa-wf" hint={t('workflowAutoHint')}>
              <Select
                id="sa-wf"
                value={send.workflowId}
                onChange={(e) => setSend({ ...send, workflowId: e.target.value })}
              >
                <option value="">{t('automatic')}</option>
                {(wfs.data ?? [])
                  .filter((w) => w.active)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={t('noteForReviewers')} htmlFor="sa-note">
              <Input
                id="sa-note"
                maxLength={500}
                value={send.note}
                onChange={(e) => setSend({ ...send, note: e.target.value })}
              />
            </Field>
            <div className="flex items-end">
              <Button type="submit" disabled={a.busy}>
                {t('send')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-sm">
          <Checkbox checked={mine} onChange={(e) => setMine(e.target.checked)} />
          {t('onlyMine')}
        </label>
        <div className="flex items-center gap-2">
          <Label htmlFor="ap-status">{t('status')}</Label>
          <Select
            id="ap-status"
            className="h-9 w-auto"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{t('all')}</option>
            {['pending', 'approved', 'rejected', 'changes_requested', 'cancelled'].map((s) => (
              <option key={s} value={s}>
                {t(`astatus.${s}` as never)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <ActionResult error={a.error} done={a.done} />
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading />
      ) : !r.data.length ? (
        <Empty>{mine ? t('nothingToApprove') : t('noApprovals')}</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {r.data.map((ap) => (
            <Card key={ap.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>
                    <Link className="hover:underline" href={`/approvals/comments-versions?post=${ap.postId}`}>
                      {ap.postTitle}
                    </Link>
                  </CardTitle>
                  <p className="text-xs text-ink-soft">
                    {t('requestedByOn', { name: ap.requestedByName ?? '–', when: date(ap.createdAt) })} ·{' '}
                    {tp(`status.${ap.postStatus}` as never)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Badge tone={decisionTone(ap.status === 'pending' ? null : ap.status)}>
                    {t(`astatus.${ap.status}` as never)}
                  </Badge>
                  {ap.stale ? <Badge tone="warn">{t('stale')}</Badge> : null}
                  {ap.overdue ? (
                    <Badge tone="bad">{t('overdue')}</Badge>
                  ) : ap.dueAt && ap.status === 'pending' ? (
                    <Badge tone="info">{t('dueBy', { when: date(ap.dueAt) })}</Badge>
                  ) : null}
                </div>
              </div>
              <StepList a={ap} />
              {ap.status === 'pending' ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {ap.canDecide ? (
                    <>
                      <Input
                        aria-label={t('commentForAuthor')}
                        placeholder={t('commentForAuthor')}
                        className="h-8 max-w-sm"
                        value={comment[ap.id] ?? ''}
                        onChange={(e) => setComment((c) => ({ ...c, [ap.id]: e.target.value }))}
                      />
                      <Button size="sm" disabled={a.busy} onClick={() => void decide(ap, 'approved')}>
                        {t('approve')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={a.busy}
                        onClick={() => void decide(ap, 'changes_requested')}
                      >
                        {t('requestChanges')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={a.busy}
                        onClick={() => void decide(ap, 'rejected')}
                      >
                        {t('reject')}
                      </Button>
                    </>
                  ) : null}
                  {ap.requestedBy === me.id || can(me.roles, 'workspace:manage') ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={a.busy}
                      onClick={async () => {
                        if (
                          await a.run(
                            `/approvals/${ap.id}/cancel`,
                            { method: 'POST' },
                            t('approvalCancelled'),
                          )
                        )
                          await r.reload();
                      }}
                    >
                      {t('cancelRequest')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/** Approvals › Workflows: who approves what, in which order, and how long each step has. */
export function Workflows({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tr = useTranslations('roles');
  const r = useResource<Workflow[]>('/workflows');
  const a = useAction();
  const allowed = can(me.roles, 'workflow:manage');
  const blank = {
    id: '',
    name: '',
    steps: [{ role: 'marketing_manager', label: '' }] as Workflow['steps'],
    scope: 'all' as Workflow['appliesTo']['scope'],
    platforms: [] as string[],
    dueHours: '24',
    active: true,
  };
  const [v, setV] = useState(blank);
  const edit = (w: Workflow) =>
    setV({
      id: w.id,
      name: w.name,
      steps: w.steps,
      scope: w.appliesTo.scope,
      platforms: w.appliesTo.platforms ?? [],
      dueHours: String(w.appliesTo.dueHours ?? 24),
      active: w.active,
    });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: v.name,
      steps: v.steps.map((s) =>
        s.guest
          ? { guest: true, ...(s.label ? { label: s.label } : {}) }
          : { role: s.role, ...(s.label ? { label: s.label } : {}) },
      ),
      appliesTo: {
        scope: v.scope,
        ...(v.scope === 'platforms' ? { platforms: v.platforms } : {}),
        dueHours: Number(v.dueHours),
      },
      active: v.active,
    };
    if (
      await a.run(
        v.id ? `/workflows/${v.id}` : '/workflows',
        { method: v.id ? 'PUT' : 'POST', body },
        t('workflowSaved', { name: v.name }),
      )
    ) {
      setV(blank);
      await r.reload();
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('workflowsIntro')}</p>
      {r.error ? (
        <Failed error={r.error} />
      ) : !r.data ? (
        <Loading />
      ) : !r.data.length ? (
        <Empty>{t('noWorkflows')}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t('name')}</Th>
              <Th>{t('steps')}</Th>
              <Th>{t('appliesTo')}</Th>
              <Th>{t('dueHours')}</Th>
              <Th>{t('status')}</Th>
              {allowed ? <Th>{t('actions')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {r.data.map((w) => (
              <Tr key={w.id}>
                <Td className="font-semibold">{w.name}</Td>
                <Td className="text-xs">
                  {w.steps
                    .map(
                      (s, i) =>
                        `${i + 1}. ${s.label || (s.guest ? t('guestReviewer') : s.role ? tr(s.role as never) : '')}`,
                    )
                    .join(' → ')}
                </Td>
                <Td className="text-xs">
                  {w.appliesTo.scope === 'platforms'
                    ? (w.appliesTo.platforms ?? []).map((p) => PLATFORM_LABEL[p] ?? p).join(', ')
                    : t(`scope.${w.appliesTo.scope}` as never)}
                </Td>
                <Td className="font-mono">{w.appliesTo.dueHours ?? 24}</Td>
                <Td>
                  <Badge tone={w.active ? 'ok' : 'navy'}>{w.active ? t('active') : t('paused')}</Badge>
                </Td>
                {allowed ? (
                  <Td>
                    <Button size="sm" variant="outline" onClick={() => edit(w)}>
                      {t('edit')}
                    </Button>
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {allowed ? (
        <Card>
          <CardTitle>{v.id ? t('editWorkflow') : t('newWorkflow')}</CardTitle>
          <form method="post" className="mt-2 flex flex-col gap-3" onSubmit={save}>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label={t('name')} htmlFor="wf-name">
                <Input
                  id="wf-name"
                  required
                  maxLength={80}
                  value={v.name}
                  onChange={(e) => setV({ ...v, name: e.target.value })}
                />
              </Field>
              <Field label={t('appliesTo')} htmlFor="wf-scope">
                <Select
                  id="wf-scope"
                  value={v.scope}
                  onChange={(e) => setV({ ...v, scope: e.target.value as typeof v.scope })}
                >
                  {(['all', 'platforms', 'campaign'] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`scope.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('dueHours')} htmlFor="wf-due" hint={t('dueHoursHint')}>
                <Input
                  id="wf-due"
                  type="number"
                  min={1}
                  max={720}
                  value={v.dueHours}
                  onChange={(e) => setV({ ...v, dueHours: e.target.value })}
                />
              </Field>
            </div>
            {v.scope === 'platforms' ? (
              <fieldset>
                <legend className="text-[13px] font-semibold text-ink-soft">{t('platforms')}</legend>
                <div className="mt-1 flex flex-wrap gap-3">
                  {PLATFORMS.map((p) => (
                    <label key={p} className="flex items-center gap-1.5 text-sm">
                      <Checkbox
                        checked={v.platforms.includes(p)}
                        onChange={(e) =>
                          setV({
                            ...v,
                            platforms: e.target.checked
                              ? [...v.platforms, p]
                              : v.platforms.filter((x) => x !== p),
                          })
                        }
                      />
                      {PLATFORM_LABEL[p]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <fieldset className="flex flex-col gap-2">
              <legend className="text-[13px] font-semibold text-ink-soft">{t('steps')}</legend>
              {v.steps.map((s, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-ink-faint">{i + 1}.</span>
                  <Select
                    aria-label={t('stepReviewer', { n: i + 1 })}
                    className="h-9 w-56"
                    value={s.guest ? 'guest' : (s.role ?? '')}
                    onChange={(e) =>
                      setV({
                        ...v,
                        steps: v.steps.map((x, j) =>
                          j === i
                            ? e.target.value === 'guest'
                              ? { guest: true, label: x.label }
                              : { role: e.target.value, label: x.label }
                            : x,
                        ),
                      })
                    }
                  >
                    {REVIEWER_ROLES.map((ro) => (
                      <option key={ro} value={ro}>
                        {tr(ro)}
                      </option>
                    ))}
                    <option value="guest">{t('guestReviewer')}</option>
                  </Select>
                  <Input
                    aria-label={t('stepLabel', { n: i + 1 })}
                    placeholder={t('stepLabelPlaceholder')}
                    className="h-9 w-56"
                    maxLength={60}
                    value={s.label ?? ''}
                    onChange={(e) =>
                      setV({
                        ...v,
                        steps: v.steps.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                      })
                    }
                  />
                  {v.steps.length > 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setV({ ...v, steps: v.steps.filter((_, j) => j !== i) })}
                    >
                      {t('remove')}
                    </Button>
                  ) : null}
                </div>
              ))}
              {v.steps.length < 5 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="self-end"
                  onClick={() =>
                    setV({ ...v, steps: [...v.steps, { role: 'marketing_manager', label: '' }] })
                  }
                >
                  {t('addStep')}
                </Button>
              ) : null}
            </fieldset>
            <label className="flex items-center gap-1.5 text-sm">
              <Checkbox checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
              {t('workflowActive')}
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={a.busy}>
                {t('save')}
              </Button>
              {v.id ? (
                <Button type="button" variant="ghost" onClick={() => setV(blank)}>
                  {t('cancel')}
                </Button>
              ) : null}
            </div>
          </form>
        </Card>
      ) : null}
      <ActionResult error={a.error} done={a.done} />
    </div>
  );
}

interface ReviewLink {
  stepId: string;
  approvalId: string;
  postId: string;
  postTitle: string;
  guestEmail: string | null;
  guestName: string | null;
  state: string;
  expiresAt: string | null;
  decision: string | null;
  decidedAt: string | null;
  comment: string | null;
}

/** Approvals › Client Review Links: single-use links for a client to approve without an account (7 days). */
export function ClientReviewLinks({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const date = useDate();
  const links = useResource<ReviewLink[]>('/review-links');
  const pending = useResource<Approval[]>('/approvals?status=pending');
  const a = useAction();
  const allowed = can(me.roles, 'post:submit') || can(me.roles, 'workflow:manage');
  const [v, setV] = useState({ approvalId: '', email: '', name: '' });
  const [made, setMade] = useState<{ url: string; expiresAt: string } | null>(null);
  const guestReady = (pending.data ?? []).filter(
    (ap) => ap.steps.find((s) => s.position === ap.currentStep)?.guest,
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('reviewLinksIntro')}</p>
      {allowed ? (
        <Card>
          <CardTitle>{t('newReviewLink')}</CardTitle>
          {!guestReady.length ? (
            <p className="mt-2 text-sm text-ink-soft">{t('noGuestStepWaiting')}</p>
          ) : (
            <form
              method="post"
              className="mt-2 grid gap-3 md:grid-cols-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await a.run<{ url: string; expiresAt: string }>(
                  `/approvals/${v.approvalId}/review-link`,
                  {
                    method: 'POST',
                    body: { email: v.email, ...(v.name ? { name: v.name } : {}), send: true },
                  },
                  t('reviewLinkSent', { email: v.email }),
                );
                if (r) {
                  setMade(r);
                  setV({ approvalId: '', email: '', name: '' });
                  await links.reload();
                }
              }}
            >
              <Field label={t('post')} htmlFor="rl-ap">
                <Select
                  id="rl-ap"
                  required
                  value={v.approvalId}
                  onChange={(e) => setV({ ...v, approvalId: e.target.value })}
                >
                  <option value="">{t('choosePost')}</option>
                  {guestReady.map((ap) => (
                    <option key={ap.id} value={ap.id}>
                      {ap.postTitle}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('guestEmail')} htmlFor="rl-email">
                <Input
                  id="rl-email"
                  type="email"
                  required
                  value={v.email}
                  onChange={(e) => setV({ ...v, email: e.target.value })}
                />
              </Field>
              <Field label={t('guestName')} htmlFor="rl-name">
                <Input
                  id="rl-name"
                  maxLength={80}
                  value={v.name}
                  onChange={(e) => setV({ ...v, name: e.target.value })}
                />
              </Field>
              <div className="flex items-end justify-end">
                <Button type="submit" disabled={a.busy}>
                  {t('createAndEmail')}
                </Button>
              </div>
            </form>
          )}
          {made ? (
            <div className="mt-3 rounded-md border border-line bg-panel p-2 text-sm">
              <p>{t('linkOnce', { when: date(made.expiresAt) })}</p>
              <code className="mt-1 block break-all font-mono text-xs">{made.url}</code>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => void navigator.clipboard?.writeText(made.url)}
              >
                {t('copyLink')}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}
      <ActionResult error={a.error} done={a.done} />
      {links.error ? (
        <Failed error={links.error} />
      ) : !links.data ? (
        <Loading />
      ) : !links.data.length ? (
        <Empty>{t('noReviewLinks')}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t('post')}</Th>
              <Th>{t('guestCol')}</Th>
              <Th>{t('status')}</Th>
              <Th>{t('expires')}</Th>
              <Th>{t('decisionCol')}</Th>
              {allowed ? <Th>{t('actions')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {links.data.map((l) => (
              <Tr key={l.stepId}>
                <Td>{l.postTitle}</Td>
                <Td className="text-xs">
                  {l.guestName ?? '–'}
                  <br />
                  <span className="font-mono text-ink-soft">{l.guestEmail}</span>
                </Td>
                <Td>
                  <Badge tone={l.state === 'active' ? 'info' : l.state === 'used' ? 'ok' : 'navy'}>
                    {t(`lstate.${l.state}` as never)}
                  </Badge>
                </Td>
                <Td className="font-mono text-xs">{date(l.expiresAt)}</Td>
                <Td className="text-xs">
                  {l.decision ? (
                    <Badge tone={decisionTone(l.decision)}>{t(`decision.${l.decision}` as never)}</Badge>
                  ) : (
                    '–'
                  )}
                  {l.comment ? <p className="italic text-ink-soft">“{l.comment}”</p> : null}
                </Td>
                {allowed ? (
                  <Td>
                    {l.state === 'active' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={a.busy}
                        onClick={async () => {
                          if (
                            await a.run(`/review-links/${l.stepId}`, { method: 'DELETE' }, t('linkRevoked'))
                          )
                            await links.reload();
                        }}
                      >
                        {t('revoke')}
                      </Button>
                    ) : null}
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}

interface Thread {
  post: { id: string; title: string; revision: number; status: string };
  comments: {
    id: string;
    parentId: string | null;
    body: string;
    author: string | null;
    guest: boolean;
    mine: boolean;
    resolvedAt: string | null;
    createdAt: string;
  }[];
  events: {
    id: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    actor: string | null;
    actorType: string;
    data: Record<string, unknown>;
    createdAt: string;
  }[];
}

/** Approvals › Comments & Versions: the discussion on one post, and every change to it. */
export function CommentsVersions({ me }: { me: Me }) {
  const t = useTranslations('eng');
  const tp = useTranslations('pub');
  const date = useDate();
  const [postId, setPostId] = useSelected('post');
  const posts = useResource<PostSummary[]>('/posts?limit=100');
  const th = useResource<Thread>(postId ? `/posts/${postId}/thread` : null);
  const a = useAction();
  const [body, setBody] = useState('');
  const canComment = can(me.roles, 'post:view');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-72 max-w-md flex-col gap-1.5">
        <Label htmlFor="cv-post">{t('post')}</Label>
        <Select id="cv-post" value={postId ?? ''} onChange={(e) => setPostId(e.target.value || null)}>
          <option value="">{t('choosePost')}</option>
          {(posts.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.title ?? p.excerpt}
            </option>
          ))}
        </Select>
      </div>
      {!postId ? (
        <Empty>{t('pickPostFirst')}</Empty>
      ) : th.error ? (
        <Failed error={th.error} />
      ) : !th.data ? (
        <Loading />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardTitle>{t('comments')}</CardTitle>
            <p className="text-xs text-ink-soft">
              {t('revisionNow', { n: th.data.post.revision })} ·{' '}
              {tp(`status.${th.data.post.status}` as never)}
            </p>
            {th.data.comments.length ? (
              <ul className="mt-2 flex flex-col divide-y divide-line">
                {th.data.comments.map((c) => (
                  <li
                    key={c.id}
                    className={`py-2 text-sm ${c.parentId ? 'pl-4' : ''} ${c.resolvedAt ? 'opacity-70' : ''}`}
                  >
                    <p>
                      <b>{c.author ?? '–'}</b> {c.guest ? <Badge tone="client">{t('guestCol')}</Badge> : null}{' '}
                      <span className="font-mono text-[11px] text-ink-faint">{date(c.createdAt)}</span>
                    </p>
                    <p className="whitespace-pre-wrap">{c.body}</p>
                    {canComment ? (
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0"
                        disabled={a.busy}
                        onClick={async () => {
                          if (
                            await a.run(`/posts/${postId}/comments/${c.id}`, {
                              method: 'PATCH',
                              body: { resolved: !c.resolvedAt },
                            })
                          )
                            await th.reload();
                        }}
                      >
                        {c.resolvedAt ? t('reopen') : t('markResolved')}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">{t('noComments')}</p>
            )}
            {canComment ? (
              <form
                method="post"
                className="mt-3 flex flex-col gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await a.run(`/posts/${postId}/comments`, { method: 'POST', body: { body } })) {
                    setBody('');
                    await th.reload();
                  }
                }}
              >
                <Label htmlFor="cv-body">{t('addComment')}</Label>
                <Textarea
                  id="cv-body"
                  required
                  maxLength={2000}
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <Button type="submit" size="sm" className="self-start" disabled={a.busy}>
                  {t('postComment')}
                </Button>
              </form>
            ) : null}
            <ActionResult error={a.error} done={a.done} />
          </Card>
          <Card>
            <CardTitle>{t('history')}</CardTitle>
            <ol className="mt-2 flex flex-col gap-1 text-sm">
              {th.data.events.map((e) => (
                <li key={e.id} className="flex flex-wrap gap-2">
                  <span className="font-mono text-[11px] text-ink-faint">{date(e.createdAt)}</span>
                  <span>{t.has(`pevent.${e.type}` as never) ? t(`pevent.${e.type}` as never) : e.type}</span>
                  {e.toStatus ? <Badge>{tp(`status.${e.toStatus}` as never)}</Badge> : null}
                  {e.actor ? <span className="text-ink-soft">· {e.actor}</span> : null}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}

/** Approvals › Audit Trail: every approval event in this workspace, newest first. */
export function AuditTrail() {
  const t = useTranslations('eng');
  const date = useDate();
  const r = useResource<
    {
      id: string;
      postId: string;
      postTitle: string;
      type: string;
      actor: string | null;
      guest: boolean;
      data: Record<string, unknown>;
      createdAt: string;
    }[]
  >('/approvals/trail?limit=200');
  if (r.error) return <Failed error={r.error} />;
  if (!r.data) return <Loading />;
  if (!r.data.length) return <Empty>{t('noTrail')}</Empty>;
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t('when')}</Th>
          <Th>{t('post')}</Th>
          <Th>{t('event')}</Th>
          <Th>{t('who')}</Th>
          <Th>{t('detail')}</Th>
        </tr>
      </thead>
      <tbody>
        {r.data.map((e) => (
          <Tr key={e.id}>
            <Td className="whitespace-nowrap font-mono text-xs">{date(e.createdAt)}</Td>
            <Td>
              <Link className="hover:underline" href={`/approvals/comments-versions?post=${e.postId}`}>
                {e.postTitle}
              </Link>
            </Td>
            <Td>{t.has(`pevent.${e.type}` as never) ? t(`pevent.${e.type}` as never) : e.type}</Td>
            <Td className="text-xs">
              {e.actor ?? '–'} {e.guest ? <Badge tone="client">{t('guestCol')}</Badge> : null}
            </Td>
            <Td className="text-xs text-ink-soft">
              {typeof e.data.comment === 'string'
                ? `“${e.data.comment}”`
                : typeof e.data.decision === 'string'
                  ? t(`decision.${e.data.decision}` as never)
                  : ''}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
