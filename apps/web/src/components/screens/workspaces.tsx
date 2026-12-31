'use client';
import { can } from '@md/core';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import type { Me, Workspace } from '@/lib/types';
import { toast } from '@/lib/toast';
import { Alert } from '@/components/ui/alert';
import { confirmAction } from '@/components/ui/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Field } from '@/components/ui/label';
import { Empty, Failed, Loading } from './states';
import { useResource } from './use-resource';

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 41);

export function Workspaces({ me }: { me: Me }) {
  const t = useTranslations('screens');
  const ts = useTranslations('shell');
  const router = useRouter();
  const { data, error, loading, reload } = useResource<Workspace[]>('/workspaces');
  const effective = me.superAdmin ? [...me.roles, 'super_admin' as const] : me.roles;
  const [form, setForm] = useState({
    name: '',
    slug: '',
    type: 'internal' as 'internal' | 'client',
    division: '',
    clientName: '',
  });
  const [msg, setMsg] = useState<{ tone: 'bad'; text: string } | null>(null);
  const act = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    let done = false;
    setMsg(null);
    try {
      await fn();
      toast(ok);
      done = true;
      await reload();
      router.refresh();
    } catch (e) {
      setMsg({ tone: 'bad', text: e instanceof ApiError ? e.message : String(e) });
    }
    return done;
  };
  if (loading && !data) return <Loading as="split" />;
  if (error) return <Failed error={error} />;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <div className="flex flex-col gap-3">
        {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        {data?.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('name')}</TableHead>
                <TableHead>{t('type')}</TableHead>
                <TableHead>{t('divisionOrClient')}</TableHead>
                <TableHead>{t('timezone')}</TableHead>
                {can(effective, 'workspace:manage') ? (
                  <TableHead>
                    <span className="sr-only">{t('actions')}</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((w) => (
                <TableRow key={w.id}>
                  <TableCell className="font-medium">{w.name}</TableCell>
                  <TableCell>
                    <Badge tone={w.type === 'internal' ? 'internal' : 'client'}>
                      {w.type === 'internal' ? ts('internal') : ts('client')}
                    </Badge>
                  </TableCell>
                  <TableCell>{w.type === 'internal' ? (w.division ?? '·') : (w.clientName ?? '·')}</TableCell>
                  <TableCell className="tabular-nums text-xs">{w.timezone}</TableCell>
                  {can(effective, 'workspace:manage') ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          if (await confirmAction(t('confirmTrash', { name: w.name })))
                            void act(
                              () => api(`/workspaces/${w.id}`, { method: 'DELETE' }),
                              t('movedToTrash', { name: w.name }),
                            );
                        }}
                      >
                        {t('moveToTrash')}
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty>{t('noWorkspaces')}</Empty>
        )}
      </div>
      {can(effective, 'workspace:create') ? (
        <Card>
          <CardTitle>{t('newWorkspace')}</CardTitle>
          <form
            method="post"
            className="mt-3 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const body = {
                name: form.name,
                slug: form.slug || slugify(form.name),
                type: form.type,
                ...(form.type === 'internal'
                  ? { division: form.division || undefined }
                  : { clientName: form.clientName }),
              };
              void act(
                () => api('/workspaces', { method: 'POST', body }),
                t('workspaceCreated', { name: form.name }),
              ).then(
                (ok) => ok && setForm({ name: '', slug: '', type: 'internal', division: '', clientName: '' }),
              );
            }}
          >
            <Field label={t('name')} htmlFor="ws-name">
              <Input
                id="ws-name"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label={t('slug')} htmlFor="ws-slug" hint={t('slugHint')}>
              <Input
                id="ws-slug"
                placeholder={slugify(form.name)}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
              />
            </Field>
            <Field label={t('type')} htmlFor="ws-type" hint={t('typeHint')}>
              <SelectField
                id="ws-type"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'internal' | 'client' })}
              >
                <option value="internal">{ts('internal')}</option>
                <option value="client">{ts('client')}</option>
              </SelectField>
            </Field>
            {form.type === 'internal' ? (
              <Field label={t('division')} htmlFor="ws-division">
                <Input
                  id="ws-division"
                  value={form.division}
                  onChange={(e) => setForm({ ...form, division: e.target.value })}
                />
              </Field>
            ) : (
              <Field label={t('clientName')} htmlFor="ws-client">
                <Input
                  id="ws-client"
                  required
                  value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                />
              </Field>
            )}
            <Button
              type="submit"
              className="ml-auto"
              disabled={form.name.trim().length < 2 || (form.type === 'client' && !form.clientName.trim())}
            >
              {t('create')}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
