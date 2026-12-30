'use client';
import { assignableRoles, can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Me } from '@/lib/types';
import { matches } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { RowMenu } from '@/components/ui/row-menu';
import { Table, TableToolbar, Td, Th, Tr } from '@/components/ui/table';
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
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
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
  const rows = data.filter(
    (m) => (!role || m.role === role) && matches(query, m.name, m.email, m.workspaceName),
  );
  return (
    <div className="flex flex-col gap-3">
      {actionError ? <Alert tone="bad">{actionError}</Alert> : null}
      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      <Card className="bg-card">
        <TableToolbar title={t('people')} searchLabel={t('searchPeople')} query={query} onQuery={setQuery}>
          <Select
            aria-label={t('role')}
            className="w-auto"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="">{t('allRoles')}</option>
            {[...new Set(data.map((m) => m.role))].map((r) => (
              <option key={r} value={r}>
                {tr(r as never)}
              </option>
            ))}
          </Select>
        </TableToolbar>
        <Table>
          <thead>
            <tr>
              <Th>{t('name')}</Th>
              <Th>{t('email')}</Th>
              <Th>{t('role')}</Th>
              <Th>{t('scope')}</Th>
              <Th>{t('twoFactor')}</Th>
              <Th>{t('lastSignIn')}</Th>
              {manage ? <Th>{t('actions')}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <Tr key={m.membershipId}>
                <Td className="max-w-32 truncate" title={m.name}>
                  {m.name}
                </Td>
                <Td className="max-w-40 truncate" title={m.email}>
                  {m.email}
                </Td>
                <Td>
                  {manage && m.userId !== me.id && options.includes(m.role as never) ? (
                    <Select
                      aria-label={t('roleFor', { name: m.name })}
                      className="h-8 w-36"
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
                    </Select>
                  ) : (
                    tr(m.role as never)
                  )}
                </Td>
                <Td className="max-w-32 truncate" title={m.workspaceName ?? t('wholeOrganisation')}>
                  {m.workspaceName ?? t('wholeOrganisation')}
                </Td>
                <Td>
                  {m.mfaEnabled ? <Badge tone="ok">{t('on')}</Badge> : <Badge tone="warn">{t('off')}</Badge>}
                </Td>
                <Td className="whitespace-nowrap">{fmt(m.lastLoginAt)}</Td>
                {manage ? (
                  <Td>
                    {m.userId !== me.id ? (
                      <RowMenu label={t('actionsFor', { name: m.name })}>
                        {options.includes(m.role as never) ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (window.confirm(t('confirmSignOut', { name: m.name })))
                                void act(async () => {
                                  await api(`/members/${m.membershipId}/sign-out`, { method: 'POST' });
                                  setNotice(t('signedOut', { name: m.name }));
                                });
                            }}
                          >
                            {t('signOut')}
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (window.confirm(t('confirmRemove', { name: m.name })))
                              void act(() => api(`/members/${m.membershipId}`, { method: 'DELETE' }));
                          }}
                        >
                          {t('remove')}
                        </Button>
                      </RowMenu>
                    ) : null}
                  </Td>
                ) : null}
              </Tr>
            ))}
          </tbody>
        </Table>
        {rows.length ? null : (
          <p role="status" className="pt-4 text-center text-sm text-ink-soft">
            {t('noPeopleMatch')}
          </p>
        )}
      </Card>
    </div>
  );
}
