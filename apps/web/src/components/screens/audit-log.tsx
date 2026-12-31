'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from './states';
import { useResource } from './use-resource';

interface Entry {
  id: string;
  action: string;
  actorId: string | null;
  actorType: string;
  entityType: string | null;
  entityId: string | null;
  ip: string | null;
  workspaceId: string | null;
  createdAt: string;
}

export function AuditLog() {
  const t = useTranslations('screens');
  const fmt = useDate();
  const [filter, setFilter] = useState('');
  const [applied, setApplied] = useState('');
  const { data, error, loading } = useResource<Entry[]>(
    `/audit-log?limit=50${applied ? `&action=${encodeURIComponent(applied)}` : ''}`,
  );
  const [more, setMore] = useState<Entry[]>([]);
  const rows = [...(data ?? []), ...more];
  return (
    <div className="flex flex-col gap-3">
      <form
        method="post"
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setMore([]);
          setApplied(filter.trim());
        }}
      >
        <label htmlFor="audit-filter" className="sr-only">
          {t('filterByAction')}
        </label>
        <Input
          id="audit-filter"
          placeholder={t('filterPlaceholder')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button type="submit" variant="outline">
          {t('filter')}
        </Button>
      </form>
      {loading && !data ? (
        <Loading as="table" />
      ) : error ? (
        <Failed error={error} />
      ) : rows.length === 0 ? (
        <Empty>{t('noAudit')}</Empty>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('when')}</TableHead>
                <TableHead>{t('action')}</TableHead>
                <TableHead>{t('actor')}</TableHead>
                <TableHead>{t('entity')}</TableHead>
                <TableHead>{t('ipAddress')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{fmt(r.createdAt)}</TableCell>
                  <TableCell className="tabular-nums text-xs">{r.action}</TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {r.actorType}
                    {r.actorId ? ` ${r.actorId.slice(0, 8)}` : ''}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {r.entityType ? `${r.entityType} ${r.entityId?.slice(0, 8) ?? ''}` : '·'}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.ip ?? '·'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length % 50 === 0 ? (
            <Button
              variant="outline"
              className="self-start"
              onClick={async () => {
                const last = rows[rows.length - 1]!;
                const next = await api<Entry[]>(
                  `/audit-log?limit=50&before=${last.id}${applied ? `&action=${encodeURIComponent(applied)}` : ''}`,
                );
                setMore([...more, ...next]);
              }}
            >
              {t('loadMore')}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
