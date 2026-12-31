import { describe, expect, it } from 'vitest';
import { MODULES, ROLES } from '@md/core';
import en from '../../../messages/en.json';
import fr from '../../../messages/fr.json';
import { pathForStep, safeReturnTo } from '../../components/auth/after-sign-in';
import { contentSecurityPolicy, mediaOrigins } from '../csp';
import { clientIpHeaders } from '../gateway';
import { MODULE_PHASE, groupModules, visibleModules } from '../nav';

describe('safeReturnTo (no open redirects)', () => {
  it.each([
    [null, '/dashboard'],
    ['', '/dashboard'],
    ['//evil.example.com', '/dashboard'],
    ['/\\evil.example.com', '/dashboard'],
    ['https://evil.example.com', '/dashboard'],
    ['javascript:alert(1)', '/dashboard'],
    ['/en/login', '/dashboard'],
    ['/signup', '/dashboard'],
    ['/fr/team/users', '/team/users'],
    ['/en', '/dashboard'],
    ['/analytics/audience?x=1', '/analytics/audience?x=1'],
  ])('%s -> %s', (raw, want) => expect(safeReturnTo(raw)).toBe(want));
});

describe('pathForStep', () => {
  it('routes each sign-in step', () => {
    expect(pathForStep('done', '/dashboard')).toBe('/dashboard');
    expect(pathForStep('mfa', '/dashboard')).toBe('/login/mfa');
    expect(pathForStep('mfa_setup', '/team/users')).toBe('/setup-2fa?returnTo=%2Fteam%2Fusers');
  });
});

describe('gateway client IP', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it('ignores client-supplied X-Forwarded-For unless a trusted edge header is configured', () => {
    expect(clientIpHeaders(h({ 'x-forwarded-for': '6.6.6.6' }), undefined)).toEqual({});
    expect(clientIpHeaders(h({ 'x-forwarded-for': '6.6.6.6' }), 'cf-connecting-ip')).toEqual({});
  });
  it('uses the trusted edge header and validates it', () => {
    expect(clientIpHeaders(h({ 'cf-connecting-ip': '41.202.1.9' }), 'cf-connecting-ip')).toEqual({
      'x-forwarded-for': '41.202.1.9',
    });
    expect(clientIpHeaders(h({ 'x-real-ip': '2001:db8::1' }), 'X-Real-IP')).toEqual({
      'x-forwarded-for': '2001:db8::1',
    });
    expect(clientIpHeaders(h({ 'x-real-ip': 'evil.example.com<script>' }), 'x-real-ip')).toEqual({});
  });
});

describe('content security policy', () => {
  it('uses a nonce with strict-dynamic, forbids framing and objects', () => {
    const p = contentSecurityPolicy('abc', false, true);
    expect(p).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(p).toContain("frame-ancestors 'none'");
    expect(p).toContain("object-src 'none'");
    expect(p).toContain('upgrade-insecure-requests');
    expect(p).not.toContain('unsafe-eval');
  });
  it('allows eval only in development and no upgrade on plain http', () => {
    const p = contentSecurityPolicy('abc', true, false);
    expect(p).toContain("'unsafe-eval'");
    expect(p).not.toContain('upgrade-insecure-requests');
  });
  it('adds Google Maps origins to images and connections only when maps are enabled', () => {
    expect(contentSecurityPolicy('abc', false, true)).not.toContain('maps.googleapis.com');
    const p = contentSecurityPolicy('abc', false, true, [], true);
    expect(p).toMatch(/img-src [^;]*https:\/\/maps\.gstatic\.com/);
    expect(p).toMatch(/connect-src [^;]*https:\/\/maps\.googleapis\.com/);
    expect(p).not.toMatch(/script-src [^;]*googleapis/);
  });
  it('adds only clean media origins to img, media and connect sources', () => {
    const m = mediaOrigins(
      ' https://media.example.com/bucket/x , javascript:alert(1), https://u:p@evil.example.com, ftp://x.example.com, http://localhost:8333 ,',
    );
    expect(m).toEqual(['https://media.example.com', 'http://localhost:8333']);
    const p = contentSecurityPolicy('abc', false, true, m);
    expect(p).toContain("img-src 'self' blob: data: https://media.example.com http://localhost:8333");
    expect(p).toContain("media-src 'self' blob: https://media.example.com");
    expect(p).toContain("connect-src 'self' https://media.example.com");
    expect(contentSecurityPolicy('abc', false, true)).toContain("connect-src 'self';");
  });
});

describe('navigation and messages', () => {
  it('every module has a build sub-phase', () => {
    for (const m of MODULES) expect(MODULE_PHASE[m.id], m.id).toMatch(/^3\.[2-6]$/);
  });
  it('Super Admin module only for super admins', () => {
    expect(visibleModules(['tenant_owner'], false).map((m) => m.id)).not.toContain('admin');
    const all = visibleModules(['tenant_owner'], true);
    expect(all).toHaveLength(22);
    // the console on top, Settings at the bottom of the sidebar
    const shown = groupModules(all).flatMap(([, mods]) => mods.map((m) => m.id));
    expect([shown[0], shown.at(-1)]).toEqual(['admin', 'settings']);
    expect(visibleModules(['client_reviewer'], false)).toHaveLength(0);
  });
  it('a super admin without an organisation only gets screens that need none', () => {
    const mods = visibleModules([], true, false);
    expect(mods.map((m) => m.id).sort()).toEqual(['admin', 'settings']);
    expect(mods.find((m) => m.id === 'settings')!.tabs.map((x) => x.slug)).toEqual(['profile']);
    expect(visibleModules([], false, false)).toHaveLength(0);
  });
  it('groups keep design-pack order', () => {
    expect(groupModules(MODULES).map(([g]) => g)[0]).toBe('Workspace');
  });
  it('English and French have the same keys and every module, tab and role is labelled', () => {
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(fr).sort()).toEqual(keys(en).sort());
    for (const m of MODULES)
      for (const t of m.tabs) {
        expect(
          (fr.modules as Record<string, { tabs: Record<string, string> }>)[m.id]!.tabs[t.slug],
          `${m.id}/${t.slug}`,
        ).toBeTruthy();
      }
    for (const r of ROLES) expect((fr.roles as Record<string, string>)[r]).toBeTruthy();
  });
  it('no French label is left in English by mistake (except proper names)', () => {
    const same = MODULES.flatMap((m) =>
      m.tabs
        .filter(
          (t) =>
            (fr.modules as Record<string, { tabs: Record<string, string> }>)[m.id]!.tabs[t.slug] === t.label,
        )
        .map((t) => t.label),
    );
    expect(
      same.filter(
        (x) =>
          !['WhatsApp', 'Mentions', 'Audience', 'Webhooks', 'Logos', 'Invitations', 'Credits'].includes(x),
      ),
    ).toEqual([]);
  });
});
