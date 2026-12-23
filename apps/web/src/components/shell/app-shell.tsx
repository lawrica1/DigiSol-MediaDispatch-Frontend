'use client';
import { findModule } from '@md/core';
import { LogOut, Menu, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { PREF, readCookie, writeCookie } from '@/lib/cookies';
import type { Me, Workspace } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { LocaleSwitch } from './locale-switch';
import { LowBandwidthToggle, ThemeToggle } from './prefs';
import { ModuleIcon } from './module-icon';

export interface ShellProps {
  me: Me;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  moduleIds: string[];
  theme: 'light' | 'dark';
  lowBandwidth: boolean;
  children: React.ReactNode;
}

export function AppShell({
  me,
  workspaces,
  activeWorkspaceId,
  moduleIds,
  theme,
  lowBandwidth,
  children,
}: ShellProps) {
  const t = useTranslations('shell');
  const tg = useTranslations('groups');
  const tm = useTranslations('modules');
  const router = useRouter();
  const params = useParams<{ module?: string; tab?: string }>();
  const [open, setOpen] = useState(false);
  const active = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  // Keep the workspace cookie in step with what the server chose (first visit or a workspace that was removed).
  // Done while rendering, not in an effect: the screen's own effects run first and their API calls need the cookie.
  if (
    typeof document !== 'undefined' &&
    activeWorkspaceId &&
    readCookie(PREF.workspace) !== activeWorkspaceId
  )
    writeCookie(PREF.workspace, activeWorkspaceId);

  const groups = new Map<string, string[]>();
  for (const id of moduleIds) {
    const g = findModule(id)!.group;
    groups.set(g, [...(groups.get(g) ?? []), id]);
  }
  const current = params.module ? findModule(params.module) : undefined;

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <nav
        aria-label={t('modules')}
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 shrink-0 overflow-y-auto border-r border-line bg-card transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
          open ? 'translate-x-0 shadow-xl' : '-translate-x-full',
        )}
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/DigiSol-Group-logo.svg"
            alt=""
            width={58}
            height={30}
            className="h-[30px] w-auto dark:hidden"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/DigiSol-Group-logo-mono-white.svg"
            alt=""
            width={58}
            height={30}
            className="hidden h-[30px] w-auto dark:block"
          />
          <div className="min-w-0">
            <b className="block text-sm text-navy">MediaDispatch</b>
            <small className="block truncate font-mono text-[10.5px] text-ink-faint">
              {me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? ''}
            </small>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto lg:hidden [&_svg]:size-5"
            aria-label={t('closeMenu')}
            onClick={() => setOpen(false)}
          >
            <X aria-hidden />
          </Button>
        </div>
        {[...groups].map(([g, ids]) => (
          <div key={g} role="group" aria-labelledby={`grp-${g}`}>
            <p
              id={`grp-${g}`}
              className="px-3.5 pb-1 pt-3 font-mono text-[10.5px] font-semibold uppercase tracking-[.08em] text-ink-faint"
            >
              {tg(g as never)}
            </p>
            <ul>
              {ids.map((id) => {
                const on = params.module === id;
                return (
                  <li key={id}>
                    <Link
                      href={`/${id}`}
                      onClick={() => setOpen(false)}
                      aria-current={on ? 'page' : undefined}
                      className={cn(
                        'mx-1.5 my-px flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] font-medium text-ink-soft hover:bg-panel hover:text-ink',
                        on && 'bg-sky-soft font-semibold text-navy shadow-[inset_3px_0_0_var(--brand-navy)]',
                      )}
                    >
                      <ModuleIcon id={id} />
                      <span className="truncate">{tm(`${id}.name` as never)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          aria-hidden
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {me.impersonation ? (
          <ImpersonationBanner name={me.impersonation.tenantName} expiresAt={me.impersonation.expiresAt} />
        ) : null}
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-2 sm:gap-3 sm:px-4">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden [&_svg]:size-5"
            aria-label={t('openMenu')}
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Menu aria-hidden />
          </Button>
          <nav aria-label={t('breadcrumb')} className="min-w-0 truncate text-[13px] text-ink-faint">
            {current ? (
              <>
                {tg(current.group as never)} ›{' '}
                <b className="text-navy">{tm(`${current.id}.name` as never)}</b>
              </>
            ) : null}
          </nav>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            {workspaces.length ? (
              <label className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[12.5px] font-semibold">
                <span className="sr-only">{t('workspace')}</span>
                {active ? (
                  <Badge tone={active.type === 'internal' ? 'internal' : 'client'}>
                    {active.type === 'internal' ? t('internal') : t('client')}
                  </Badge>
                ) : null}
                <Select
                  className="h-auto w-auto max-w-[8.5rem] border-0 bg-transparent p-0 text-[12.5px] sm:max-w-[11rem]"
                  value={activeWorkspaceId ?? ''}
                  onChange={(e) => {
                    writeCookie(PREF.workspace, e.target.value);
                    router.refresh();
                  }}
                  data-testid="workspace-switcher"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}
            {me.tenants.length > 1 ? (
              <label className="hidden items-center sm:flex">
                <span className="sr-only">{t('organisation')}</span>
                <Select
                  className="h-8 w-auto max-w-[10rem] bg-card text-[12.5px]"
                  value={me.activeTenantId ?? ''}
                  onChange={async (e) => {
                    await api('/auth/switch-tenant', { method: 'POST', body: { tenantId: e.target.value } });
                    document.cookie = `${PREF.workspace}=; Path=/; Max-Age=0`;
                    router.refresh();
                  }}
                >
                  {me.tenants.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              </label>
            ) : null}
            <LocaleSwitch />
            <LowBandwidthToggle initial={lowBandwidth} />
            <ThemeToggle initial={theme} />
            <span
              className="hidden max-w-[10rem] truncate text-[13px] font-medium md:inline"
              title={me.email}
            >
              {me.name}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="text-ink-soft"
              aria-label={t('signOut')}
              title={t('signOut')}
              onClick={async () => {
                await api('/auth/logout', { method: 'POST', noRefresh: true }).catch(() => undefined);
                router.replace('/login?signedOut=1');
              }}
            >
              <LogOut aria-hidden />
            </Button>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 border-t-[3px] px-4 py-5 sm:px-6',
            active?.type === 'client' ? 'border-t-warn' : 'border-t-navy',
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

/** Shown on every screen while a DigiSol admin views an organisation read-only; ending it signs the admin out. */
function ImpersonationBanner({ name, expiresAt }: { name: string; expiresAt: string }) {
  const t = useTranslations('adm');
  const router = useRouter();
  const locale = useLocale();
  const when = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    timeStyle: 'short',
    timeZone: 'Africa/Douala',
  }).format(new Date(expiresAt));
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 bg-warn px-4 py-2 text-sm font-semibold text-on-primary"
    >
      <span>{t('impBanner', { name, when })}</span>
      <Button
        variant="outline"
        size="sm"
        className="h-7 border-on-primary/60 bg-transparent px-2 text-on-primary hover:bg-on-primary/10"
        onClick={async () => {
          await api('/impersonation/end', { method: 'POST' }).catch(() => undefined);
          router.replace('/login?signedOut=1');
        }}
      >
        {t('impEnd')}
      </Button>
    </div>
  );
}
