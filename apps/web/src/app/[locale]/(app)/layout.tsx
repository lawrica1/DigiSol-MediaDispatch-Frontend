import { toLocale } from '@/i18n/routing';
import { setRequestLocale } from 'next-intl/server';
import { cookies, headers } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { AccessProvider } from '@/lib/access';
import { getMe, getWorkspaces } from '@/lib/api-server';
import { PREF } from '@/lib/cookies';
import { visibleModules } from '@/lib/nav';

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const path =
    ((await headers()).get('x-md-path') ?? '/dashboard').replace(/^\/(en|fr)(?=\/|$)/, '') || '/dashboard';
  const me = await getMe();
  if (!me.data) return redirect({ href: `/login?returnTo=${encodeURIComponent(path)}`, locale });
  if (!me.data.mfaVerified)
    return redirect({
      href: `${me.data.mfaEnabled ? '/login/mfa' : '/setup-2fa'}?returnTo=${encodeURIComponent(path)}`,
      locale,
    });

  // No active organisation (a super admin outside every organisation): the API would refuse the list.
  const hasOrg = me.data.activeTenantId !== null;
  const workspaces = ((hasOrg ? (await getWorkspaces()).data : null) ?? []).filter((w) => !w.deletedAt);
  const jar = await cookies();
  const wanted = jar.get(PREF.workspace)?.value;
  // Default: the organisation's first workspace (ids are UUIDv7, so the smallest is the oldest), e.g. "DigiSol Group".
  const oldest = [...workspaces].sort((a, b) => (a.id < b.id ? -1 : 1))[0] ?? null;
  const active = workspaces.find((w) => w.id === wanted) ?? oldest;
  const modules = visibleModules(me.data.roles, me.data.superAdmin, hasOrg).map((m) => ({
    id: m.id,
    tabs: m.tabs.map((x) => x.slug),
  }));
  return (
    <AppShell
      me={me.data}
      workspaces={workspaces}
      activeWorkspaceId={active?.id ?? null}
      modules={modules}
      theme={jar.get(PREF.theme)?.value === 'dark' ? 'dark' : 'light'}
      lowBandwidth={jar.get(PREF.lowBandwidth)?.value === '1'}
      sidebarOpen={jar.get(PREF.sidebar)?.value !== '0'}
    >
      <AccessProvider modules={modules}>{children}</AccessProvider>
    </AppShell>
  );
}
