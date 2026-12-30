'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PLATFORM_FIELDS, toForm, toSettings, type SettingField } from '@/lib/platform-settings';
import { PLATFORM_LABEL, type Version } from '@/lib/publishing';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { Field } from '@/components/ui/label';
import { Failed } from '../states';
import { useResource } from '../use-resource';

/** What TikTok, YouTube, Pinterest and Google Business Profile ask for on every post. Other platforms: nothing. */
export function PlatformFields({
  v,
  disabled,
  onSave,
}: {
  v: Version;
  disabled: boolean;
  onSave: (patch: { settings: Record<string, unknown>; linked?: true }) => void;
}) {
  const t = useTranslations('pub');
  const fields = PLATFORM_FIELDS[v.platform] ?? [];
  const [form, setForm] = useState(() => toForm(fields, v.settings));
  const boards = useResource<{ id: string; name: string }[]>(
    v.platform === 'pinterest' ? `/channels/${v.channelId}/targets` : null,
  );
  if (!fields.length) return null;
  // The API works out the Google post type while syncing with the master, which a version with its own text skips.
  const lockTopic = v.platform === 'google_business' && !v.linked;
  const platform = PLATFORM_LABEL[v.platform] ?? v.platform;

  const control = (f: SettingField, id: string) => {
    const value = String(form[f.key] ?? '');
    const set = (x: string) => setForm({ ...form, [f.key]: x });
    if (f.kind === 'text' || f.kind === 'date')
      return (
        <Input
          id={id}
          type={f.kind}
          required={!!f.required}
          disabled={disabled}
          maxLength={f.kind === 'text' ? 500 : undefined}
          min={f.key === 'endDate' ? String(form.startDate ?? '') : undefined}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      );
    const options: (readonly [string, string])[] =
      f.kind === 'board'
        ? (boards.data ?? []).map((b) => [b.id, b.name] as const)
        : (f.kind === 'yesno' ? ['yes', 'no'] : (f.options ?? [])).map(
            (o) => [o, t(`setOption.${o}` as never)] as const,
          );
    return (
      <SelectField
        id={id}
        required={!!f.required}
        disabled={disabled || (f.key === 'topic' && lockTopic)}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">{f.required ? t('setChoose') : t('setNone')}</option>
        {options.map(([o, label]) => (
          <option key={o} value={o}>
            {label}
          </option>
        ))}
      </SelectField>
    );
  };

  return (
    <form
      method="post"
      className="mt-3 flex flex-col gap-3 border-t border-line pt-3"
      data-testid={`settings-${v.platform}`}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          settings: toSettings(fields, form),
          ...(v.platform === 'google_business' && v.linked ? { linked: true as const } : {}),
        });
      }}
    >
      <b className="text-sm text-foreground">{t('setTitle', { platform })}</b>
      {lockTopic ? <Alert tone="info">{t('setTopicLocked')}</Alert> : null}
      {boards.error ? <Failed error={boards.error} /> : null}
      {fields
        .filter((f) => !f.when || f.when(form))
        .map((f) => {
          const id = `set-${f.key}-${v.id}`;
          const label = t(`set.${f.key}` as never);
          return f.kind === 'check' ? (
            <label key={f.key} htmlFor={id} className="flex items-start gap-2 text-sm">
              <Checkbox
                id={id}
                className="mt-0.5"
                required={!!f.required}
                disabled={disabled}
                checked={form[f.key] === true}
                onCheckedChange={(checked) => setForm({ ...form, [f.key]: checked === true })}
              />
              <span>{label}</span>
            </label>
          ) : (
            <Field key={f.key} label={label} htmlFor={id}>
              {control(f, id)}
            </Field>
          );
        })}
      {disabled ? null : (
        <div>
          <Button type="submit" size="sm">
            {t('setSave', { platform })}
          </Button>
        </div>
      )}
    </form>
  );
}
