/**
 * The inspector's small inputs, as view functions: a labelled row, a read-only
 * value, a slider with a number box, and the option selects. Each takes the
 * message to send as a function of the new value, so the component that draws
 * it decides what the change means.
 */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { ANCHOR_OPTIONS, BLEND_MODES, CLIP_OPTIONS, FIT_OPTIONS } from '@/lib/inspector-config'
import { OverflowText } from './OverflowText'

export const SELECT_CLASS =
  'w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'

/** A label on the left and a control on the right. */
export const FieldRow = <M, C extends View.Children<M> | View.Content<M, any>>(h: Html.H<M>, options: { readonly label: string; readonly key?: string; readonly children: C }) =>
  (options.key === undefined ? h.div : h.div.key(options.key)).class('flex items-center gap-2 min-h-[22px] mb-[3px]').children(
    h.label.class('group w-20 shrink-0 select-none min-w-0').children(OverflowText(h, { text: options.label, className: 'text-[12px] text-gray-300 truncate block' })),
    h.div.class('flex-1 min-w-0').children(options.children),
  )

export const ReadonlyValue = <M>(h: Html.H<M>, value: string) =>
  OverflowText(h, { text: value, className: 'text-[12px] text-gray-500 font-mono truncate block' })

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

const RANGE_CLASS = `flex-1 min-w-0 h-3.5 accent-[#2a6da3] appearance-none bg-transparent
          [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:bg-[#383838] [&::-webkit-slider-runnable-track]:rounded-full
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#999] [&::-webkit-slider-thumb]:border-none [&::-webkit-slider-thumb]:-mt-[3.5px] [&::-webkit-slider-thumb]:cursor-pointer
          [&::-webkit-slider-thumb]:hover:bg-[#bbb]`

/**
 * A slider and a number box for one number. Both show `value`, clamped to the
 * range, and both report a clamped number. An empty or non-numeric box reports nothing.
 */
export const RangedInput = <M>(
  h: Html.H<M>,
  options: {
    readonly value: number
    readonly min: number
    readonly max: number
    readonly step: number
    readonly onChange: (value: number) => M
  },
) => {
  const { min, max, step, onChange } = options
  const shown = String(clamp(options.value, min, max))
  const report = (text: string): M | undefined => {
    if (text === '') return undefined
    const n = Number(text)
    return Number.isFinite(n) ? onChange(clamp(n, min, max)) : undefined
  }
  return h.span.class('flex w-full gap-1 items-center').children(
    h.input
      .key('range')
      .attr('type', 'range')
      .attr('min', String(min))
      .attr('max', String(max))
      .attr('step', String(step))
      .value(shown)
      .on('input', ({ value }) => report(value))
      .class(RANGE_CLASS),
    h.input
      .key('number')
      .attr('type', 'number')
      .attr('min', String(min))
      .attr('max', String(max))
      .attr('step', String(step))
      .value(shown)
      .on('input', ({ value }) => report(value))
      .class('w-20 shrink-0 bg-[#222] border border-[#333] text-gray-300 text-[12px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'),
  )
}

/** A select of plain string options, each its own label. */
export const OptionSelect = <M>(
  h: Html.H<M>,
  options: { readonly value: string; readonly options: ReadonlyArray<string>; readonly onChange: (value: string) => M; readonly className?: string },
) =>
  h.select
    .value(options.value)
    .on('change', ({ value }) => options.onChange(value))
    .class(options.className ?? SELECT_CLASS)
    .children(options.options.map((option) => h.option.key(option).attr('value', option).children(option)))

export const AnchorSelect = <M>(h: Html.H<M>, options: { readonly value: string | undefined; readonly onChange: (value: string) => M }) =>
  OptionSelect(h, { value: options.value ?? 'top-left', options: ANCHOR_OPTIONS, onChange: options.onChange })

export const BlendSelect = <M>(h: Html.H<M>, options: { readonly value: string; readonly onChange: (value: string) => M }) =>
  OptionSelect(h, { value: options.value, options: BLEND_MODES, onChange: options.onChange })

export const FitSelect = <M>(h: Html.H<M>, options: { readonly value: string; readonly onChange: (value: string) => M }) =>
  OptionSelect(h, { value: options.value, options: FIT_OPTIONS, onChange: options.onChange })

/** The clip select: the empty option reports `undefined`, which clears the property. */
export const ClipSelect = <M>(h: Html.H<M>, options: { readonly value: string; readonly onChange: (value: string | undefined) => M }) =>
  h.select
    .value(options.value)
    .on('change', ({ value }) => options.onChange(value || undefined))
    .class(SELECT_CLASS)
    .children(CLIP_OPTIONS.map(({ value, label }) => h.option.key(value).attr('value', value).children(label)))

const SECTION_HEADER_CLASS = 'w-full flex items-center gap-1 py-1 px-1.5 bg-[#303030] border-t border-b border-[#444]'
const SECTION_TITLE_CLASS = 'text-[13px] font-bold text-gray-100 truncate block flex-1 min-w-0'

/** A titled block of fields that is always open. */
export const InspectorSection = <M, C extends View.Children<M>>(h: Html.H<M>, options: { readonly title: string; readonly key?: string; readonly children: C }) =>
  h.div
    .key(options.key ?? options.title)
    .class('mt-1.5')
    .children(
      h.div.class(SECTION_HEADER_CLASS).children(OverflowText(h, { text: options.title, className: SECTION_TITLE_CLASS, wrapperClassName: 'flex-1' })),
      h.div.class('pt-1.5 pb-0.5 px-1').children(options.children),
    )

/** A titled block of fields with a header button that opens and closes it. The caller keeps `open`. */
export const CollapsibleSection = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  options: { readonly title: string; readonly open: boolean; readonly onToggle: M; readonly children: C },
) =>
  h.div
    .key(options.title)
    .class('mt-1.5')
    .children(
      h.button
        .attr('type', 'button')
        .on('click', options.onToggle)
        .attr('aria-expanded', options.open ? 'true' : 'false')
        .class(`${SECTION_HEADER_CLASS} text-left hover:bg-[#353535]`)
        .children(
          h.span.class('w-3 shrink-0 text-[11px] text-gray-500').children(options.open ? 'v' : '>'),
          OverflowText(h, { text: options.title, className: SECTION_TITLE_CLASS, wrapperClassName: 'flex-1' }),
        ),
      options.open && h.div.class('pt-1.5 pb-0.5 px-1').children(options.children),
    )
