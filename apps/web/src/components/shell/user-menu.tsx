'use client';
import { ChevronDown, CircleUser, Gauge, Languages, LogOut, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DropdownMenu } from 'radix-ui';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useLocaleSwitch } from './locale-switch';
import { useLowBandwidth, useTheme } from './prefs';

const item =
  'flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm outline-none select-none data-[highlighted]:bg-sidebar-hover data-[highlighted]:text-sidebar-hover-ink [&_svg]:size-4 [&_svg]:shrink-0';

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.at(-1)! : '';
  return ([...words[0]!].slice(0, 1).join('') + [...last].slice(0, 1).join('')).toUpperCase();
};

/** The person's name in the header: profile, language, theme, low-bandwidth mode and sign out. */
export function UserMenu({
  me,
  theme: initialTheme,
  lowBandwidth,
  profile,
}: {
  me: Me;
  theme: 'light' | 'dark';
  lowBandwidth: boolean;
  /** Whether the person may open their profile page. */
  profile: boolean;
}) {
  const t = useTranslations('shell');
  const router = useRouter();
  // Kept here, not in the menu: its content is unmounted each time it closes.
  const theme = useTheme(initialTheme);
  const lb = useLowBandwidth(lowBandwidth);
  const language = useLocaleSwitch();
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          className="gap-2 px-1.5 text-[13px] has-[>svg]:px-1.5"
          title={me.email}
          data-testid="user-menu"
        >
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-full bg-navy-soft text-[11px] font-semibold text-navy"
          >
            {initials(me.name || me.email)}
          </span>
          <span className="sr-only">{t('account')}: </span>
          <span className="sr-only md:not-sr-only md:max-w-[10rem] md:truncate">{me.name}</span>
          <ChevronDown aria-hidden className="text-ink-faint" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 w-64 rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <DropdownMenu.Label className="px-2.5 py-2">
            <span className="block truncate text-sm font-semibold">{me.name}</span>
            <span className="block truncate text-xs text-ink-faint">{me.email}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          {profile ? (
            <DropdownMenu.Item asChild className={item}>
              <Link href="/settings/profile">
                <CircleUser aria-hidden />
                {t('profile')}
              </Link>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item className={item} lang={language.other} onSelect={language.change}>
            <Languages aria-hidden />
            {t('switchLanguage')}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={item} onSelect={theme.toggle}>
            {theme.next === 'dark' ? <Moon aria-hidden /> : <Sun aria-hidden />}
            {t(theme.next === 'dark' ? 'darkMode' : 'lightMode')}
          </DropdownMenu.Item>
          <DropdownMenu.CheckboxItem
            className={item}
            checked={lb.on}
            onCheckedChange={lb.toggle}
            // Stays open, so the switch is seen to change.
            onSelect={(e) => e.preventDefault()}
            title={t(lb.on ? 'lowBandwidthOn' : 'lowBandwidthOff')}
          >
            <Gauge aria-hidden />
            {t('lowBandwidth')}
            <span
              aria-hidden
              className={cn(
                'ml-auto flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors',
                lb.on ? 'justify-end bg-primary' : 'bg-ink-faint',
              )}
            >
              <span className="size-3 rounded-full bg-card" />
            </span>
          </DropdownMenu.CheckboxItem>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            className={item}
            onSelect={async () => {
              await api('/auth/logout', { method: 'POST', noRefresh: true }).catch(() => undefined);
              router.replace('/login?signedOut=1');
            }}
          >
            <LogOut aria-hidden />
            {t('signOut')}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
