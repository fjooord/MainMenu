/**
 * The schema-driven property fields (the old PropertySection, PropertyField
 * and DescriptionPopover) as view functions. The component that draws them
 * keeps which sections are open and which description shows, and decides
 * what each change means.
 */
import { Mount } from '@effect/ui'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import type { PropertyDef, Section, SelectOption } from '@/types/property-schema'
import { AnchorSelect, BlendSelect, ClipSelect, FitSelect, RangedInput } from '../components/inputs/fields'

const TEXT_INPUT_CLASS = 'w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'
const COLOR_TEXT_CLASS =
  'min-w-0 flex-1 bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'

/** `#abc` reads `#aabbcc`; anything that is not a hex color reads a neutral gray. */
export const hexColor = (value: unknown): string => {
  const raw = String(value ?? '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw
  const short = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(raw)
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : '#4e5f6c'
}

const optionValue = (option: SelectOption) => (typeof option === 'string' ? option : option.value)
const optionLabel = (option: SelectOption) => (typeof option === 'string' ? option : option.label)

/**
 * Places a description popover below its anchor, the first button of the
 * row it sits in, and reports Escape or a press outside the popover and the
 * anchor.
 */
export const PlaceDescription = Mount.makeStream('PlaceDescription', { args: { id: Schema.String } }, (popover: HTMLElement) =>
  Stream.callback<void>(
    Effect.fnUntraced(function* (queue) {
      const anchor = popover.parentElement?.querySelector('button') ?? null
      const place = () => {
        if (!anchor) return
        const rect = anchor.getBoundingClientRect()
        popover.style.top = `${rect.bottom + 4}px`
        popover.style.left = `${rect.left}px`
      }
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') Queue.offerUnsafe(queue, undefined)
      }
      const onPress = (event: MouseEvent) => {
        const target = event.target instanceof Node ? event.target : null
        if (target && (popover.contains(target) || anchor?.contains(target))) return
        Queue.offerUnsafe(queue, undefined)
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          place()
          document.addEventListener('keydown', onKey)
          document.addEventListener('mousedown', onPress)
        }),
        () =>
          Effect.sync(() => {
            document.removeEventListener('keydown', onKey)
            document.removeEventListener('mousedown', onPress)
          }),
      )
    }),
  ),
)

const DescriptionPopover = <M>(h: Html.H<M>, options: { readonly id: string; readonly label: string; readonly description: string; readonly onDismiss: M }) =>
  h.div
    .key(`description:${options.id}`)
    .class('fixed z-50 max-w-[260px] rounded-sm border border-[#3a3a3a] bg-[#111] px-2 py-1.5 text-gray-200 shadow-lg')
    .attr('role', 'tooltip')
    .onMount(PlaceDescription({ id: options.id }).pipe(Mount.map(() => options.onDismiss)))
    .children(
      h.div.class('text-[12px] font-semibold text-gray-100').children(options.label),
      h.div.class('mt-0.5 whitespace-pre-line text-[11px] leading-tight text-gray-300').children(options.description),
    )

/** What the property views need from the component that draws them. */
export interface PropertyViewState<M> {
  /** Whether the section `id` is open, given its default. */
  readonly isOpen: (id: string, byDefault: boolean) => boolean
  readonly onToggleOpen: (id: string, byDefault: boolean) => M
  /** The id of the one description that shows, or null. */
  readonly openDescription: string | null
  readonly onToggleDescription: (id: string) => M
  readonly onDismissDescription: M
}

const PropertyInput = <M>(h: Html.H<M>, def: PropertyDef, value: unknown, onChange: (next: unknown) => M): View.Content<M> | null => {
  const current = value !== undefined ? value : def.default
  switch (def.type) {
    case 'number':
      return RangedInput(h, { value: Number(current ?? 0), min: def.min ?? 0, max: def.max ?? 1, step: def.step ?? 0.01, onChange })
    case 'string':
      return h.input
        .attr('type', 'text')
        .value(String(current ?? ''))
        .on('input', ({ value: next }) => onChange(next))
        .class(TEXT_INPUT_CLASS)
    case 'color': {
      const hex = hexColor(current)
      return h.div.class('flex items-center gap-2 min-w-0').children(
        h.input
          .key('swatch')
          .attr('type', 'color')
          .value(hex)
          .on('input', ({ value: next }) => onChange(next))
          .class('h-6 w-8 shrink-0 bg-transparent border border-[#333] rounded-sm cursor-pointer'),
        h.input
          .key('text')
          .attr('type', 'text')
          .value(String(current ?? hex))
          .on('input', ({ value: next }) => onChange(next))
          .class(COLOR_TEXT_CLASS),
      )
    }
    case 'boolean':
      return h.input
        .attr('type', 'checkbox')
        .checked(Boolean(current))
        .on('change', ({ checked }) => onChange(checked))
        .class('accent-[#4a8fc2]')
    case 'select': {
      const first = def.options[0]
      return h.select
        .value(String(current ?? (first === undefined ? '' : optionValue(first))))
        .on('change', ({ value: next }) => onChange(next))
        .class(TEXT_INPUT_CLASS)
        .children(def.options.map((option) => h.option.key(optionValue(option)).attr('value', optionValue(option)).children(optionLabel(option))))
    }
    case 'blend':
      return BlendSelect(h, { value: String(current ?? 'normal'), onChange })
    case 'fit':
      return FitSelect(h, { value: String(current ?? 'cover'), onChange })
    case 'clip':
      return ClipSelect(h, { value: String(current ?? ''), onChange })
    case 'anchor':
      return AnchorSelect(h, { value: typeof current === 'string' ? current : undefined, onChange })
  }
}

const PropertyField = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly id: string
    readonly propertyKey: string
    readonly def: PropertyDef
    readonly value: unknown
    readonly state: PropertyViewState<M>
    readonly onChange: (key: string, next: unknown) => M
  },
) => {
  const { id, def, state } = options
  const description = def.description
  return h.div
    .key(options.key)
    .class('flex items-center gap-2 min-h-[22px] mb-[3px]')
    .children(
      h.div.class('w-20 shrink-0 min-w-0').children(
        h.button
          .attr('type', 'button')
          .on('click', () => (description ? state.onToggleDescription(id) : undefined))
          .disabled(!description)
          .class(`block w-full truncate bg-transparent border-0 p-0 text-left text-[12px] text-gray-300 ${description ? 'cursor-pointer hover:underline' : 'cursor-default'}`)
          .attr('title', def.label)
          .children(def.label),
      ),
      h.div.class('flex-1 min-w-0').children(PropertyInput(h, def, options.value, (next) => options.onChange(options.propertyKey, next))),
      description && state.openDescription === id && DescriptionPopover(h, { id, label: def.label, description, onDismiss: state.onDismissDescription }),
    )
}

/** One schema section, its fields, and its nested sections. */
export const PropertySection = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string
    readonly section: Section
    readonly values: Readonly<Record<string, unknown>>
    readonly depth?: number
    readonly state: PropertyViewState<M>
    readonly onChange: (key: string, next: unknown) => M
  },
): View.Content<M> => {
  const { section, values, state } = options
  const depth = options.depth ?? 0
  const top = depth === 0
  const description = section.description
  const canCollapse = section.collapsible ?? (!top || section.defaultOpen === false)
  const byDefault = section.defaultOpen ?? top
  const collapsed = canCollapse && !state.isOpen(section.id, byDefault)
  const descriptionId = `section:${section.id}`
  return h.div
    .key(options.key)
    .class(top ? 'mt-1.5 rounded border border-[#333] bg-[#1a1a1a]' : 'mt-1')
    .attr('style', top ? undefined : `margin-left: ${depth * 8}px;`)
    .children(
      h.div.class(top ? 'w-full flex items-center gap-1 py-1 px-2 bg-[#252525] rounded-t border-b border-[#333]' : 'w-full flex items-center gap-1 py-0.5 px-0.5').children(
        h.button
          .attr('type', 'button')
          .on('click', () => (canCollapse ? state.onToggleOpen(section.id, byDefault) : description ? state.onToggleDescription(descriptionId) : undefined))
          .disabled(!canCollapse && !description)
          .attr('aria-expanded', canCollapse ? (collapsed ? 'false' : 'true') : undefined)
          .class(
            `${
              top
                ? 'text-[12px] font-semibold text-gray-200 truncate flex-1 text-left bg-transparent border-0 p-0'
                : 'text-[11px] font-semibold text-gray-300 truncate flex-1 text-left bg-transparent border-0 p-0'
            } ${canCollapse || description ? 'cursor-pointer hover:underline' : 'cursor-default'}`,
          )
          .attr('title', section.label)
          .children(canCollapse ? `${collapsed ? '>' : 'v'} ${section.label}` : section.label),
        canCollapse &&
          description &&
          h.button
            .attr('type', 'button')
            .on('click', state.onToggleDescription(descriptionId))
            .class('h-4 w-4 shrink-0 rounded-sm border border-[#3a3a3a] bg-[#1d1d1d] text-[10px] leading-none text-gray-400 hover:text-gray-200')
            .attr('aria-label', `${section.label} description`)
            .children('i'),
      ),
      !collapsed &&
        h.div.class(top ? 'pt-1.5 pb-1.5 px-2' : 'pt-1').children(
          Object.entries(section.properties ?? {}).map(([key, def]) =>
            PropertyField(h, { key, id: `field:${section.id}/${key}`, propertyKey: key, def, value: values[key], state, onChange: options.onChange }),
          ),
          (section.sections ?? []).map((child) => PropertySection(h, { key: child.id, section: child, values, depth: depth + 1, state, onChange: options.onChange })),
        ),
      description &&
        state.openDescription === descriptionId &&
        DescriptionPopover(h, { id: descriptionId, label: section.label, description, onDismiss: state.onDismissDescription }),
    )
}
