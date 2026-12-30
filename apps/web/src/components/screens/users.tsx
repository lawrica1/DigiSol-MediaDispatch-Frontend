'use client';
import { assignableRoles, can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { Alert } from '@/components/ui/alert';
import { confirmAction } from '@/components/ui/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from './states';
import { useResource } from './use-resource';

interface Member {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  workspaceId: string | null;
  workspaceName: string | null;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
}

export function Users({ me }: { me: Me }) {
  const t = useTranslations('screens');
  const tr = useTranslations('roles');
  const fmt = useDate();
  const { data, error, loading, reload } = useResource<Member[]>('/members');
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const effective = me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles;
  const manage = can(effective, 'member:manage');
  const options = assignableRoles(effective);
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    setNotice(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : String(e));
    }
  };
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  if (!data?.length) return <Empty>{t('noMembers')}</Empty>;
  return (
    <div className="flex flex-col gap-3">
      {actionError ? <Alert tone="bad">{actionError}</Alert> : null}
      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('name')}</TableHead>
            <TableHead>{t('email')}</TableHead>
            <TableHead>{t('role')}</TableHead>
            <TableHead>{t('scope')}</TableHead>
            <TableHead>{t('twoFactor')}</TableHead>
            <TableHead>{t('lastSignIn')}</TableHead>
            {manage ? (
              <TableHead>
                <span className="sr-only">{t('actions')}</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((m) => (
            <TableRow key={m.membershipId}>
              <TableCell className="font-medium">{m.name}</TableCell>
              <TableCell>{m.email}</TableCell>
              <TableCell>
                {manage && m.userId !== me.id && options.includes(m.role as never) ? (
                  <SelectField
                    aria-label={t('roleFor', { name: m.name })}
                    className="h-8 w-auto"
                    value={m.role}
                    onChange={(e) =>
                      void act(() =>
                        api(`/members/${m.membershipId}`, {
                          method: 'PATCH',
                          body: { role: e.target.value },
                        }),
                      )
                    }
                  >
                    {options.map((r) => (
                      <option key={r} value={r}>
                        {tr(r)}
                      </option>
                    ))}
                  </SelectField>
                ) : (
                  tr(m.role as never)
                )}
              </TableCell>
              <TableCell>{m.workspaceName ?? t('wholeOrganisation')}</TableCell>
              <TableCell>
                {m.mfaEnabled ? <Badge tone="ok">{t('on')}</Badge> : <Badge tone="warn">{t('off')}</Badge>}
              </TableCell>
              <TableCell className="whitespace-nowrap">{fmt(m.lastLoginAt)}</TableCell>
              {manage ? (
                <TableCell className="whitespace-nowrap">
                  {m.userId !== me.id && options.includes(m.role as never) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (await confirmAction(t('confirmSignOut', { name: m.name })))
                          void act(async () => {
                            await api(`/members/${m.membershipId}/sign-out`, { method: 'POST' });
                            setNotice(t('signedOut', { name: m.name }));
                          });
                      }}
                    >
                      {t('signOut')}
                    </Button>
                  ) : null}
                  {m.userId !== me.id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (await confirmAction(t('confirmRemove', { name: m.name })))
                          void act(() => api(`/members/${m.membershipId}`, { method: 'DELETE' }));
                      }}
                    >
                      {t('remove')}
                    </Button>
                  ) : null}
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
