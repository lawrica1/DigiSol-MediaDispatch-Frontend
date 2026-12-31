import { describe, expect, it } from 'vitest';
import { findModule, MODULES, PERMISSIONS } from './index.js';

describe('modules', () => {
  it('has the 22 modules and 132 child tabs: design pack v1.0 plus the Super Admin dashboard, minus System Health', () => {
    expect(MODULES).toHaveLength(22);
    expect(MODULES.reduce((n, m) => n + m.tabs.length, 0)).toBe(132);
  });
  it('uses unique ids and tab slugs per module and known permissions', () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(22);
    for (const m of MODULES) {
      expect(new Set(m.tabs.map((t) => t.slug)).size).toBe(m.tabs.length);
      expect(PERMISSIONS).toContain(m.permission);
    }
    expect(findModule('studio')?.tabs.map((t) => t.label)).toContain('Template Library');
    expect(findModule('nope')).toBeUndefined();
  });
});
