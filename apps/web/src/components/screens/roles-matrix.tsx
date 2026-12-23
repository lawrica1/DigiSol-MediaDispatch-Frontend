import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '@md/core';
import { useTranslations } from 'next-intl';
import { Table, Td, Th, Tr } from '@/components/ui/table';

/** Read-only view of the RBAC matrix that the API enforces (same source: @md/core). */
export function RolesMatrix() {
  const t = useTranslations('screens');
  const tr = useTranslations('roles');
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('rolesIntro')}</p>
      <Table className="text-xs">
        <thead>
          <tr>
            <Th>{t('permission')}</Th>
            {ROLES.map((r) => (
              <Th key={r} className="text-center">
                {tr(r)}
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERMISSIONS.map((p) => (
            <Tr key={p}>
              <Td className="font-mono">{p}</Td>
              {ROLES.map((r) => (
                <Td key={r} className="text-center">
                  {ROLE_PERMISSIONS[r].has(p) ? (
                    <span aria-label={t('allowed')}>●</span>
                  ) : (
                    <span className="text-ink-faint" aria-label={t('notAllowed')}>
                      ·
                    </span>
                  )}
                </Td>
              ))}
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
