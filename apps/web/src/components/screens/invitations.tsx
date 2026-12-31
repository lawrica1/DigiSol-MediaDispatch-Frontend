'use client';
import { assignableRoles, can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Me, Workspace } from '@/lib/types';
import { toast } from '@/lib/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field } from '@/components/ui/label';
import { Empty, Failed, Loading, useDate } from './states';
import { useResource } from './use-resource';

interface Invitation {
  id: string;
  email: string;
  role: string;
  workspaceId: string | null;
  expiresAt: string;
}

export function Invitations({ me }: { me: Me }) {
  const t = useTranslations('screens');
  const tr = useTranslations('roles');
  const fmt = useDate();
  const effective = me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles;
  const roles = assignableRoles(effective);
  const allowed = can(effective, 'member:invite');
  const list = useResource<Invitation[]>(allowed ? '/invitations' : null);
  const ws = useResource<Workspace[]>('/workspaces');
  const tenantWide = effective.includes('tenant_owner') || effective.includes('super_admin');
  const [form, setForm] = useState({
    email: '',
    role: roles[roles.length - 1] ?? 'analyst',
    workspaceId: '',
  });
  const [msg, setMsg] = useState<{ tone: 'bad'; text: string } | null>(null);
  if (!allowed) return <Alert tone="info">{t('noPermission')}</Alert>;
  if (list.loading && !list.data) return <Loading as="split" />;
  if (list.error) return <Failed error={list.error} />;
  const wsName = (id: string | null) =>
    id ? (ws.data?.find((w) => w.id === id)?.name ?? '·') : t('wholeOrganisation');
  const act = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    let done = false;
    setMsg(null);
    try {
      await fn();
      toast(ok);
      done = true;
      await list.reload();
    } catch (e) {
      setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
    }
    return done;
  };
  const rows = list.data ?? [];
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-3">
        {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('email')}</TableHead>
                <TableHead>{t('role')}</TableHead>
                <TableHead>{t('scope')}</TableHead>
                <TableHead>{t('expires')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i) => (
                <TableRow key={i.id}>
                  <TableCell>{i.email}</TableCell>
                  <TableCell>{tr(i.role as never)}</TableCell>
                  <TableCell>{wsName(i.workspaceId)}</TableCell>
                  <TableCell className="whitespace-nowrap">{fmt(i.expiresAt)}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void act(
                          () => api(`/invitations/${i.id}`, { method: 'DELETE' }),
                          t('invitationRevoked'),
                        )
                      }
                    >
                      {t('revoke')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noInvitations')}</Empty>
        )}
      </div>
      <Card>
        <CardTitle>{t('inviteSomeone')}</CardTitle>
        <form
          method="post"
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const workspaceId = form.workspaceId || (tenantWide ? null : (ws.data?.[0]?.id ?? null));
            void act(
              () =>
                api('/invitations', {
                  method: 'POST',
                  body: { email: form.email.trim(), role: form.role, workspaceId },
                }),
              t('invitationSent', { email: form.email }),
            ).then((ok) => ok && setForm({ ...form, email: '' }));
          }}
        >
          <Field label={t('email')} htmlFor="inv-email">
            <Input
              id="inv-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label={t('role')} htmlFor="inv-role">
            <SelectField
              id="inv-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {tr(r)}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label={t('scope')} htmlFor="inv-ws">
            <SelectField
              id="inv-ws"
              value={form.workspaceId}
              onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}
            >
              {tenantWide ? <option value="">{t('wholeOrganisation')}</option> : null}
              {(ws.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectField>
          </Field>
          <Button type="submit" disabled={!form.email.includes('@')}>
            {t('sendInvitation')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
