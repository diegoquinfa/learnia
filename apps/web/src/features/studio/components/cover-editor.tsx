import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import type { ReactNode } from 'react'
import { COVER_COLORS, COVER_PALETTE, type CoverColor } from '#/shared/ui/course-cover'
import { InlineError } from '#/shared/ui/feedback'
import { useCourseForm, type CourseFormOptions } from '../hooks/use-course-form'
import { COLOR_NAMES } from './course-form'
import { SaveStatus } from './status'

const onCover =
  'min-h-0 resize-none border-0 border-b border-ink/50 bg-transparent px-0 focus-visible:border-ink'

/** The course poster with its title, description and color open for editing. */
export function CoverEditor({
  children,
  ...options
}: CourseFormOptions & {
  /** The relief, on the color being picked. */
  children: (color: CoverColor) => ReactNode
}) {
  const { form, error, saved, dirty } = useCourseForm(options)
  const color = useStore(form.store, (state) => state.values.coverColor)
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5 p-5 transition-colors duration-500 max-md:-mx-5 max-md:-mt-8 md:p-8 lg:sticky lg:top-24 lg:col-span-5 lg:min-h-[min(100dvh-8rem,48rem)] lg:self-start [&_label]:text-soft"
      style={{ backgroundColor: COVER_PALETTE[color] }}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="title">
        {(field) => (
          <field.TextareaField
            label={m.studio_field_title()}
            rows={1}
            autoComplete="off"
            className={`type-heading! field-sizing-content ${onCover}`}
            // One line of text that wraps: Enter saves, as in any title field.
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
          />
        )}
      </form.AppField>
      {children(color)}
      <form.AppField name="description">
        {(field) => (
          <field.TextareaField
            label={`${m.studio_field_description()} (${m.common_optional()})`}
            rows={2}
            className={`field-sizing-content text-sm ${onCover}`}
          />
        )}
      </form.AppField>
      <form.AppField name="coverColor">
        {(field) => (
          <fieldset>
            <legend className="label-mono mb-3 text-soft">
              {m.studio_field_cover()}
              <span aria-hidden className="text-ink">
                {' / '}
                {COLOR_NAMES[field.state.value]()}
              </span>
            </legend>
            <div className="flex flex-wrap gap-3">
              {COVER_COLORS.map((option) => (
                <label key={option} className="cursor-pointer">
                  <input
                    type="radio"
                    name={field.name}
                    value={option}
                    checked={field.state.value === option}
                    onChange={() => field.handleChange(option)}
                    className="peer sr-only"
                  />
                  <span className="sr-only">{COLOR_NAMES[option]()}</span>
                  <span
                    aria-hidden
                    className="block size-9 border border-ink/30 outline-offset-2 outline-ink peer-checked:outline peer-focus-visible:outline peer-focus-visible:outline-signal"
                    style={{ backgroundColor: COVER_PALETTE[option] }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <div className="flex items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{m.common_save()}</form.SubmitButton>
        </form.AppForm>
        <SaveStatus dirty={dirty} saved={saved} />
      </div>
    </form>
  )
}
