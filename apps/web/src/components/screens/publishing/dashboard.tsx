'use client';
import { CalendarClock, Send, TriangleAlert, Share2 } from 'lucide-react';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Link } from '@/i18n/navigation';
import type { Me } from '@/lib/types';
import {
  PLATFORM_LABEL,
  setCurrentPostId,
  statusTone,
  useLiveStatus,
  type Dashboard,
} from '@/lib/publishing';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Kpi } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, Failed, Loading, useDate } from '../states';
import { ErrorText } from './error-text';
import { useResource } from '../use-resource';
import { HealthBadge } from './channels';

function useDashboard() {
  const r = useResource<Dashboard>('/dashboard');
  const { reload } = r;
  useLiveStatus(useCallback(() => void reload(), [reload]));
  return r;
}

function OpenPost({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Link
      className="hover:text-navy hover:underline"
      href={`/compose/schedule-publish?post=${id}`}
      onClick={() => setCurrentPostId(id)}
    >
      {children}
    </Link>
  );
}

function Platforms({ list }: { list: { platform: string; status: string }[] }) {
  const t = useTranslations('pub');
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((p, i) => (
        <Badge
          key={`${p.platform}-${i}`}
          tone={statusTone(p.status)}
          title={t(`status.${p.status}` as never)}
        >
          {PLATFORM_LABEL[p.platform] ?? p.platform}
        </Badge>
      ))}
    </span>
  );
}

/** Dashboard › Overview: KPIs, what needs action, what goes out today. */
export function Overview() {
  const t = useTranslations('pub');
  const date = useDate();
  const { data, error, loading } = useDashboard();
  if (loading && !data) return <Loading as="dashboard" />;
  if (error) return <Failed error={error} />;
  if (!data) return null;
  const k = data.kpis;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={CalendarClock}
          label={t('kpi.scheduledToday')}
          value={k.scheduledToday}
          href="/dashboard/today-s-schedule"
          note={t('kpi.scheduledTotal', { n: k.scheduled })}
        />
        <Kpi icon={Send} label={t('kpi.published7d')} value={k.published7d} href="/calendar/month-week-day" />
        <Kpi icon={TriangleAlert} label={t('kpi.needsAction')} value={k.needsAction} href="#needs-action" />
        <Kpi
          icon={Share2}
          label={t('kpi.channels')}
          value={k.channels}
          href="/dashboard/channel-health"
          note={t('kpi.attention', { n: k.channelsNeedingAttention })}
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card id="needs-action">
          <CardTitle>{t('needsAction')}</CardTitle>
          {data.failed.length ? (
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {data.failed.map((f) => (
                <li key={f.versionId} className="py-2 text-sm">
                  <OpenPost id={f.postId}>
                    <b>{PLATFORM_LABEL[f.platform]}</b> · {f.title}
                  </OpenPost>
                  {f.error ? (
                    <ErrorText error={f.error} />
                  ) : (
                    <p className="text-xs text-bad">{t('status.failed')}</p>
                  )}
                  <p className="tabular-nums text-xs text-ink-faint">{date(f.updatedAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ok">{t('nothingFailed')}</p>
          )}
        </Card>
        <Card>
          <CardTitle>{t('todaysPosts')}</CardTitle>
          {data.today.length ? (
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {data.today.map((p) => (
                <li key={p.postId} className="flex flex-col gap-1 py-2 text-sm">
                  <span>
                    <span className="mr-2 tabular-nums text-xs text-ink-faint">{date(p.runAt)}</span>
                    <OpenPost id={p.postId}>{p.title}</OpenPost>
                  </span>
                  <Platforms list={p.platforms} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">{t('nothingToday')}</p>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Dashboard › Today's Schedule */
export function TodaySchedule() {
  const t = useTranslations('pub');
  const date = useDate();
  const { data, error, loading } = useDashboard();
  if (loading && !data) return <Loading as="table" />;
  if (error) return <Failed error={error} />;
  if (!data?.today.length) return <Empty>{t('nothingToday')}</Empty>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('time')}</TableHead>
          <TableHead>{t('post')}</TableHead>
          <TableHead>{t('statusCol')}</TableHead>
          <TableHead>{t('channels')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.today.map((p) => (
          <TableRow key={p.postId}>
            <TableCell className="tabular-nums text-xs">{date(p.runAt)}</TableCell>
            <TableCell>
              <OpenPost id={p.postId}>{p.title}</OpenPost>
            </TableCell>
            <TableCell>
              <Badge tone={statusTone(p.status)}>{t(`status.${p.status}` as never)}</Badge>
            </TableCell>
            <TableCell>
              <Platforms list={p.platforms} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Dashboard › Channel Health: a compact view; full checks live in Channels › Channel Health. */
export function DashboardChannelHealth() {
  const t = useTranslations('pub');
  const { data, error, loading } = useDashboard();
  if (loading && !data) return <Loading as="cards" />;
  if (error) return <Failed error={error} />;
  if (!data?.channels.length)
    return (
      <Empty>
        {t('noChannels')}{' '}
        <Link className="text-info underline" href="/channels/add-channel?from=/dashboard/channel-health">
          {t('addChannel')}
        </Link>
      </Empty>
    );
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {data.channels.map((c) => (
        <Card key={c.id}>
          <div className="flex items-center justify-between gap-2">
            <b className="text-sm">{c.name}</b>
            <HealthBadge health={c.health} />
          </div>
          <p className="text-xs text-ink-soft">{PLATFORM_LABEL[c.platform]}</p>
          {c.healthDetail ? <p className="mt-1 text-xs text-ink-soft">{c.healthDetail}</p> : null}
        </Card>
      ))}
    </div>
  );
}

/** Dashboard › Quick Create: shortcuts into Compose with a fresh draft. */
export function QuickCreate({ me }: { me: Me }) {
  const t = useTranslations('pub');
  const r = me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Card>
        <CardTitle>{t('quick.post')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('quick.postBody')}</p>
        {can(r, 'post:create') ? (
          <Button asChild className="mt-3 ml-auto flex w-fit" size="sm">
            <Link
              href="/compose/master-post?from=/dashboard/quick-create"
              onClick={() => setCurrentPostId(null)}
            >
              {t('newPost')}
            </Link>
          </Button>
        ) : null}
      </Card>
      <Card>
        <CardTitle>{t('quick.channel')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('quick.channelBody')}</p>
        {can(r, 'channel:connect') ? (
          <Button asChild className="mt-3 ml-auto flex w-fit" size="sm" variant="outline">
            <Link href="/channels/add-channel?from=/dashboard/quick-create">{t('addChannel')}</Link>
          </Button>
        ) : null}
      </Card>
      <Card>
        <CardTitle>{t('quick.template')}</CardTitle>
        <p className="mt-1 text-sm text-ink-soft">{t('quick.templateBody')}</p>
        <Button asChild className="mt-3 ml-auto flex w-fit" size="sm" variant="outline">
          <Link href="/studio/template-library?from=/dashboard/quick-create">{t('quick.openStudio')}</Link>
        </Button>
      </Card>
    </div>
  );
}
