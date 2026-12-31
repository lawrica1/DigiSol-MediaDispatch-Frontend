'use client';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Failed, Loading, useDate } from './states';
import { useResource } from './use-resource';

interface Session {
  id: string;
  deviceName: string | null;
  ip: string | null;
  lastUsedAt: string;
  createdAt: string;
  current: boolean;
}

export function Sessions() {
  const t = useTranslations('screens');
  const fmt = useDate();
  const { data, error, loading, reload } = useResource<Session[]>('/sessions');
  if (loading && !data) return <Loading as="table" />;
  if (error) return <Failed error={error} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('sessionsIntro')}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('device')}</TableHead>
            <TableHead>{t('ipAddress')}</TableHead>
            <TableHead>{t('signedIn')}</TableHead>
            <TableHead>{t('lastActive')}</TableHead>
            <TableHead>
              <span className="sr-only">{t('actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(data ?? []).map((s) => (
            <TableRow key={s.id}>
              <TableCell className="max-w-[22rem] truncate" title={s.deviceName ?? ''}>
                {s.deviceName ?? t('unknownDevice')}{' '}
                {s.current ? <Badge tone="ok">{t('thisDevice')}</Badge> : null}
              </TableCell>
              <TableCell className="font-mono text-xs">{s.ip ?? '·'}</TableCell>
              <TableCell className="whitespace-nowrap">{fmt(s.createdAt)}</TableCell>
              <TableCell className="whitespace-nowrap">{fmt(s.lastUsedAt)}</TableCell>
              <TableCell>
                {!s.current ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void api(`/sessions/${s.id}`, { method: 'DELETE' }).then(reload)}
                  >
                    {t('signOutDevice')}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
