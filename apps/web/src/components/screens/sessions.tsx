'use client';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, Td, Th, Tr } from '@/components/ui/table';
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
  if (loading && !data) return <Loading />;
  if (error) return <Failed error={error} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('sessionsIntro')}</p>
      <Table>
        <thead>
          <tr>
            <Th>{t('device')}</Th>
            <Th>{t('ipAddress')}</Th>
            <Th>{t('signedIn')}</Th>
            <Th>{t('lastActive')}</Th>
            <Th>
              <span className="sr-only">{t('actions')}</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((s) => (
            <Tr key={s.id}>
              <Td className="max-w-[22rem] truncate" title={s.deviceName ?? ''}>
                {s.deviceName ?? t('unknownDevice')}{' '}
                {s.current ? <Badge tone="ok">{t('thisDevice')}</Badge> : null}
              </Td>
              <Td className="font-mono text-xs">{s.ip ?? '·'}</Td>
              <Td className="whitespace-nowrap">{fmt(s.createdAt)}</Td>
              <Td className="whitespace-nowrap">{fmt(s.lastUsedAt)}</Td>
              <Td>
                {!s.current ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void api(`/sessions/${s.id}`, { method: 'DELETE' }).then(reload)}
                  >
                    {t('signOutDevice')}
                  </Button>
                ) : null}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
