import { createFormHook, createFormHookContexts, revalidateLogic } from '@tanstack/react-form'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from './button'
import { Field } from './field'
import { Input, Textarea } from './input'
import { Select } from './select'

const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

type FieldText = { label: ReactNode; hint?: ReactNode; hideLabel?: boolean }

function firstError(errors: unknown[]): string | undefined {
  const error = errors.find(Boolean)
  return typeof error === 'string' ? error : (error as { message?: string } | undefined)?.message
}

function TextField({
  label,
  hint,
  hideLabel,
  ...props
}: FieldText & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur'>) {
  const field = useFieldContext<string>()
  return (
    <Field
      label={label}
      hint={hint}
      hideLabel={hideLabel}
      error={firstError(field.state.meta.errors)}
    >
      {(control) => (
        <Input
          {...props}
          {...control}
          name={field.name}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => field.handleChange(event.target.value)}
        />
      )}
    </Field>
  )
}

function TextareaField({
  label,
  hint,
  hideLabel,
  ...props
}: FieldText & Omit<ComponentProps<'textarea'>, 'value' | 'onChange' | 'onBlur'>) {
  const field = useFieldContext<string>()
  return (
    <Field
      label={label}
      hint={hint}
      hideLabel={hideLabel}
      error={firstError(field.state.meta.errors)}
    >
      {(control) => (
        <Textarea
          {...props}
          {...control}
          name={field.name}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => field.handleChange(event.target.value)}
        />
      )}
    </Field>
  )
}

function SelectField({
  label,
  hint,
  options,
}: FieldText & { options: ReadonlyArray<{ value: string; label: string }> }) {
  const field = useFieldContext<string>()
  return (
    <Field label={label} hint={hint} error={firstError(field.state.meta.errors)}>
      {(control) => (
        <Select
          {...control}
          options={options}
          value={field.state.value}
          onValueChange={field.handleChange}
        />
      )}
    </Field>
  )
}

function SubmitButton(props: ComponentProps<typeof Button>) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button
          type="submit"
          // Not `disabled`: that would drop keyboard focus to the page.
          aria-disabled={isSubmitting}
          aria-busy={isSubmitting}
          // TanStack Form runs a second submit; Enter in a field also clicks this button.
          onClick={(event) => {
            if (form.state.isSubmitting) event.preventDefault()
          }}
          {...props}
        />
      )}
    </form.Subscribe>
  )
}

/** TanStack Form with the house fields: `form.AppField` + `field.TextField`. */
export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextareaField, SelectField },
  formComponents: { SubmitButton },
})

/** Validate on submit, then on every change. Use with `validators: { onDynamic: zodSchema }`. */
export const submitThenChange = revalidateLogic()
