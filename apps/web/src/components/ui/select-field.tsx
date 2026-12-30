'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

type OptionProps = { value?: string | number; disabled?: boolean; children?: React.ReactNode };
type Option = { value: string; label: React.ReactNode; disabled: boolean };

/** The <option> elements among the children, also inside fragments and arrays. */
function optionsOf(children: React.ReactNode): Option[] {
  return React.Children.toArray(children).flatMap((c): Option[] => {
    if (!React.isValidElement<OptionProps>(c)) return [];
    if (c.type !== 'option') return optionsOf(c.props.children);
    const { value, disabled, children: label } = c.props;
    return [{ value: String(value ?? label ?? ''), label, disabled: !!disabled }];
  });
}

// Radix keeps '' for "nothing chosen", so an <option value=""> gets this value inside the list.
const EMPTY = '__empty__';

/**
 * shadcn Select for forms: options are written as <option> and `onChange` receives `{ target: { value } }`.
 * Like a native select, it shows the first option when `value` matches none of them.
 */
export function SelectField({
  value,
  onChange,
  children,
  className,
  disabled,
  required,
  name,
  ...props
}: Omit<React.ComponentProps<typeof SelectTrigger>, 'value' | 'onChange' | 'name'> & {
  value: string | number;
  onChange: (e: { target: { value: string } }) => void;
  required?: boolean;
  name?: string;
}) {
  const options = optionsOf(children);
  const shown = options.find((o) => o.value === String(value)) ?? options.find((o) => !o.disabled);
  // A required field with the empty option chosen stays '' so the browser asks for a choice.
  const inner = !shown || (required && shown.value === '') ? '' : shown.value || EMPTY;
  return (
    <Select
      value={inner}
      onValueChange={(v) => {
        // Radix reports '' when the chosen option leaves the list; a person can only pick an item.
        if (v) onChange({ target: { value: v === EMPTY ? '' : v } });
      }}
      disabled={disabled}
      required={required}
      name={name}
    >
      <SelectTrigger className={cn('w-full', className)} {...props}>
        <SelectValue placeholder={shown?.label}>
          <span className="truncate">{shown?.label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value || EMPTY} disabled={o.disabled} data-value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
