'use client';
import { findModule } from '@md/core';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { PREF, readCookie, setTabWorkspace, switchWorkspace, writeCookie } from '@/lib/cookies';
import { INNER_SCREENS } from '@/lib/nav';
import type { Me, Workspace } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ConfirmHost } from '@/components/ui/confirm';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { SelectField } from '@/components/ui/select-field';
import { LocaleSwitch } from './locale-switch';
import { LowBandwidthToggle, ThemeToggle } from './prefs';
import { ModuleIcon } from './module-icon';

export interface ShellProps {
  me: Me;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  /** The modules this person may open, each with the subpages they may open. */
  modules: { id: string; tabs: string[] }[];
  theme: 'light' | 'dark';
  lowBandwidth: boolean;
  /** Desktop only: whether the sidebar is shown (phones always start with it closed). */
  sidebarOpen: boolean;
  children: React.ReactNode;
}

export function AppShell({
  me,
  workspaces,
  activeWorkspaceId,
  modules,
  theme,
  lowBandwidth,
  sidebarOpen,
  children,
}: ShellProps) {
  const t = useTranslations('shell');
  const tg = useTranslations('groups');
  const tm = useTranslations('modules');
  const router = useRouter();
  const params = useParams<{ module?: string; tab?: string }>();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(!sidebarOpen);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  // Phones: a drawer over the page. Desktop: hides or shows the sidebar, remembered for the next visit.
  const showMenu = (show: boolean) => {
    if (!window.matchMedia('(min-width: 64rem)').matches) return setOpen(show);
    setCollapsed(!show);
    writeCookie(PREF.sidebar, show ? '1' : '0');
    // The pressed button disappears: keep keyboard focus on the one that replaces it.
    requestAnimationFrame(() => (show ? closeBtn : menuBtn).current?.focus());
  };
  const active = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  // This tab's requests go to the workspace the server rendered (and the badge shows), never to whatever another tab
  // last put in the shared cookie. The cookie follows too (first visit or a workspace that was removed).
  // Done while rendering, not in an effect: the screen's own effects run first and their API calls need it.
  if (typeof document !== 'undefined') {
    setTabWorkspace(activeWorkspaceId ?? undefined);
    if (activeWorkspaceId && readCookie(PREF.workspace) !== activeWorkspaceId)
      writeCookie(PREF.workspace, activeWorkspaceId);
  }

  // The phone drawer closes when the window grows to the desktop layout, which has its own sidebar.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 64rem)');
    const close = () => wide.matches && setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  // Another tab may have switched the shared cookie: take it back when this tab is used again, so the pages the
  // server renders for this tab stay in the workspace it shows.
  useEffect(() => {
    if (!activeWorkspaceId) return;
    const reclaim = () => {
      if (document.visibilityState === 'visible' && readCookie(PREF.workspace) !== activeWorkspaceId)
        writeCookie(PREF.workspace, activeWorkspaceId);
    };
    window.addEventListener('focus', reclaim);
    document.addEventListener('visibilitychange', reclaim);
    return () => {
      window.removeEventListener('focus', reclaim);
      document.removeEventListener('visibilitychange', reclaim);
    };
  }, [activeWorkspaceId]);

  const groups = new Map<string, ShellProps['modules']>();
  for (const m of modules) {
    const g = findModule(m.id)!.group;
    groups.set(g, [...(groups.get(g) ?? []), m]);
  }
  const current = params.module ? findModule(params.module) : undefined;
  const sidebarProps = {
    groups,
    tenantName: me.tenants.find((x) => x.id === me.activeTenantId)?.name ?? '',
    onNavigate: () => setOpen(false),
    onClose: () => showMenu(false),
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="skip-link">
        {t('skipToContent')}
      </a>
      <SidebarNav
        {...sidebarProps}
        closeRef={closeBtn}
        className={cn('sticky top-0 hidden h-dvh w-64 shrink-0 border-r', !collapsed && 'lg:block')}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-describedby={undefined}
          className="w-64 gap-0 p-0"
        >
          <SheetTitle className="sr-only">{t('modules')}</SheetTitle>
          <SidebarNav {...sidebarProps} className="h-full" />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        {me.impersonation ? (
          <ImpersonationBanner name={me.impersonation.tenantName} expiresAt={me.impersonation.expiresAt} />
        ) : null}
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-card px-3 py-2 sm:gap-3 sm:px-4">
          <Button
            variant="ghost"
            size="icon"
            ref={menuBtn}
            className={cn('[&_svg]:size-5', !collapsed && 'lg:hidden')}
            aria-label={t('openMenu')}
            title={t('openMenu')}
            aria-expanded={open}
            onClick={() => showMenu(true)}
          >
            <Menu aria-hidden />
          </Button>
          <nav aria-label={t('breadcrumb')} className="min-w-0 truncate text-[13px] text-ink-faint">
            {current ? (
              <>
                {tg(current.group as never)} ›{' '}
                <b className="text-foreground">{tm(`${current.id}.name` as never)}</b>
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
                <SelectField
                  className="h-auto w-auto max-w-[8.5rem] border-0 bg-transparent p-0 text-[12.5px] sm:max-w-[11rem]"
                  value={activeWorkspaceId ?? ''}
                  onChange={(e) => {
                    switchWorkspace(e.target.value);
                    router.refresh();
                  }}
                  data-testid="workspace-switcher"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </SelectField>
              </label>
            ) : null}
            {me.tenants.length > 1 ? (
              <label className="flex items-center">
                <span className="sr-only">{t('organisation')}</span>
                <SelectField
                  className="h-8 w-auto max-w-[10rem] bg-card text-[12.5px]"
                  value={me.activeTenantId ?? ''}
                  onChange={async (e) => {
                    await api('/auth/switch-tenant', { method: 'POST', body: { tenantId: e.target.value } });
                    document.cookie = `${PREF.workspace}=; Path=/; Max-Age=0`;
                    setTabWorkspace(undefined); // the old workspace belongs to the previous organisation
                    router.refresh();
                  }}
                >
                  {me.tenants.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </SelectField>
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
          data-workspace-type={active?.type ?? 'internal'}
          className="min-w-0 flex-1 px-4 py-6 sm:px-6"
        >
          {children}
        </main>
      </div>
      <ConfirmHost />
    </div>
  );
}

/** The module list: the sidebar on desktop, inside a sheet on phones. */
function SidebarNav({
  groups,
  tenantName,
  onNavigate,
  onClose,
  closeRef,
  className,
}: {
  groups: Map<string, ShellProps['modules']>;
  tenantName: string;
  onNavigate: () => void;
  onClose: () => void;
  closeRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}) {
  const t = useTranslations('shell');
  const tg = useTranslations('groups');
  const tm = useTranslations('modules');
  const uid = useId();
  const params = useParams<{ module?: string; tab?: string }>();
  // One module's list of subpages is open at a time: the current module's, until the user opens or closes another.
  const [openModule, setOpenModule] = useState<string | null>(params.module ?? null);
  const [seenModule, setSeenModule] = useState(params.module);
  if (seenModule !== params.module) {
    setSeenModule(params.module);
    setOpenModule(params.module ?? null);
  }
  // Bring the current page's link into view in the sidebar (centred, only if it is out of view). Scrolls the
  // sidebar alone, never the page; skipped when its module's list is closed.
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = sidebar.current;
    const cur = nav?.querySelector<HTMLElement>('[aria-current=page]');
    if (!nav || !cur?.offsetParent) return;
    const n = nav.getBoundingClientRect();
    const c = cur.getBoundingClientRect();
    if (c.top < n.top || c.bottom > n.bottom) nav.scrollTop += c.top - n.top - (n.height - c.height) / 2;
  }, [params.module, params.tab]);
  return (
    <nav
      ref={sidebar}
      aria-label={t('modules')}
      className={cn(
        'overflow-y-auto bg-card [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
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
          <b className="block text-sm text-foreground">MediaDispatch</b>
          <small className="block truncate tabular-nums text-xs text-ink-faint">{tenantName}</small>
        </div>
        <Button
          variant="ghost"
          size="icon"
          ref={closeRef}
          className="ml-auto [&_svg]:size-5"
          aria-label={t('closeMenu')}
          title={t('closeMenu')}
          onClick={onClose}
        >
          <X aria-hidden />
        </Button>
      </div>
      {[...groups].map(([g, mods]) => (
        <div key={g} role="group" aria-labelledby={`${uid}-${g}`}>
          <p id={`${uid}-${g}`} className="px-4 pt-4 pb-1 text-xs font-medium text-muted-foreground">
            {tg(g as never)}
          </p>
          <ul>
            {mods.map(({ id, tabs }) => {
              const on = params.module === id;
              const expanded = openModule === id;
              // The console's pages are unrelated to each other: a link each, not a list to open.
              if (id === 'admin')
                return tabs.map((slug) => {
                  const cur = on && params.tab === slug;
                  return (
                    <li key={slug}>
                      <Link
                        href={`/${id}/${slug}`}
                        onClick={onNavigate}
                        aria-current={cur ? 'page' : undefined}
                        className={cn(
                          'mx-1.5 my-px flex w-[calc(100%-0.75rem)] items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] font-medium text-ink-soft hover:bg-accent hover:text-accent-foreground',
                          cur && 'bg-accent font-semibold text-accent-foreground',
                        )}
                      >
                        <ModuleIcon id={`${id}/${slug}`} />
                        <span className="truncate">{tm(`${id}.tabs.${slug}` as never)}</span>
                      </Link>
                    </li>
                  );
                });
              return (
                <Collapsible
                  key={id}
                  asChild
                  open={expanded}
                  onOpenChange={(o) => setOpenModule(o ? id : null)}
                >
                  <li>
                    <CollapsibleTrigger
                      className={cn(
                        'mx-1.5 my-px flex w-[calc(100%-0.75rem)] items-center gap-2.5 rounded-md px-2.5 py-[7px] text-left text-[13.5px] font-medium text-ink-soft hover:bg-accent hover:text-accent-foreground',
                        on && 'font-semibold text-foreground',
                      )}
                    >
                      <ModuleIcon id={id} />
                      <span className="truncate">{tm(`${id}.name` as never)}</span>
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          'ml-auto size-4 shrink-0 transition-transform',
                          expanded && 'rotate-180',
                        )}
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent asChild>
                      <ul>
                        {tabs.map((slug) => {
                          if (`${id}/${slug}` in INNER_SCREENS) return null;
                          const cur = on && (INNER_SCREENS[`${id}/${params.tab}`] ?? params.tab) === slug;
                          return (
                            <li key={slug}>
                              <Link
                                href={`/${id}/${slug}`}
                                onClick={onNavigate}
                                aria-current={cur ? 'page' : undefined}
                                className={cn(
                                  'my-px ml-[2.6rem] mr-1.5 block truncate rounded-md px-2.5 py-[5px] text-[13px] text-ink-soft hover:bg-accent hover:text-accent-foreground',
                                  cur &&
                                    'bg-accent font-semibold text-accent-foreground hover:bg-accent hover:text-accent-foreground',
                                )}
                              >
                                {tm(`${id}.tabs.${slug}` as never)}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </CollapsibleContent>
                  </li>
                </Collapsible>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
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
