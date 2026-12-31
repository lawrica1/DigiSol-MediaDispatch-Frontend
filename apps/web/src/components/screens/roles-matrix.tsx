import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '@md/core';
import { useTranslations } from 'next-intl';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Read-only view of the RBAC matrix that the API enforces (same source: @md/core). */
export function RolesMatrix() {
  const t = useTranslations('screens');
  const tr = useTranslations('roles');
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{t('rolesIntro')}</p>
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead>{t('permission')}</TableHead>
            {ROLES.map((r) => (
              <TableHead key={r} className="text-center">
                {tr(r)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {PERMISSIONS.map((p) => (
            <TableRow key={p}>
              <TableCell className="tabular-nums">{p}</TableCell>
              {ROLES.map((r) => (
                <TableCell key={r} className="text-center">
                  {ROLE_PERMISSIONS[r].has(p) ? (
                    <span aria-label={t('allowed')}>●</span>
                  ) : (
                    <span className="text-ink-faint" aria-label={t('notAllowed')}>
                      ·
                    </span>
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
