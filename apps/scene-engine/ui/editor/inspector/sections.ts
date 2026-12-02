/**
 * The layer inspector's smaller sections as view functions (the old
 * TextSection, SlotsSection, EventsSection, ManifestPropertyField and the
 * position inputs). Each reports a change through a callback, and LayerForm
 * decides what the change does to the layer.
 */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { EVENT_ACTIONS, EVENT_TRIGGERS, NUMERIC_PROPERTY_STEPS, POSITION_X_OPTIONS, POSITION_Y_OPTIONS } from '@/lib/inspector-config'
import { fontEntriesFromRegistry } from '@/renderer/font-registry'
import type { EventBinding, ManifestProperty, Registry, Slot } from '@/types/scene'
import { BlendSelect, FieldRow, FitSelect, InspectorSection, RangedInput, ReadonlyValue } from '../components/inputs/fields'
import { hexColor } from './PropertyFields'

const INPUT_CLASS = 'w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'

const steps = (key: string) => NUMERIC_PROPERTY_STEPS[key] ?? { min: 0, max: 1, step: 0.01 }

type AxisValue = number | string | undefined

const percentForPin = (value: AxisValue) => {
  if (value === 'center' || value === 'middle') return 50
  if (value === 'right' || value === 'bottom') return 100
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** A pin select (left, center, …) with a custom percent slider. */
export const PositionAxisInput = <M>(h: Html.H<M>, options: { readonly axis: 'x' | 'y'; readonly value: AxisValue; readonly onChange: (value: number | string) => M }) => {
  const { axis, value, onChange } = options
  const pins: ReadonlyArray<string> = axis === 'x' ? POSITION_X_OPTIONS : POSITION_Y_OPTIONS
  const selected = typeof value === 'string' && pins.includes(value) ? value : 'custom'
  return h.div.class('flex items-center gap-1.5 min-w-0').children(
    h.select
      .value(selected)
      .on('change', ({ value: next }) => onChange(next === 'custom' ? percentForPin(value) : next))
      .class('w-[84px] shrink-0 bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none')
      .children(pins.map((pin) => h.option.key(pin).attr('value', pin).children(pin))),
    selected === 'custom' &&
      h.div.class('flex-1 min-w-0').children(RangedInput(h, { value: typeof value === 'number' ? value : percentForPin(value), ...steps(axis), onChange })),
  )
}

const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900]
const TEXT_ALIGNS = ['left', 'center', 'right']

export const TextSection = <M>(
  h: Html.H<M>,
  options: { readonly properties: Readonly<Record<string, unknown>>; readonly registry: Registry | null; readonly onChange: (key: string, value: unknown) => M },
) => {
  const { properties, onChange } = options
  const families = new Set(['FolkPro'])
  for (const font of fontEntriesFromRegistry(options.registry)) families.add(font.family)
  const fontFamilies = [...families].sort((a, b) => a.localeCompare(b))
  const numberOr = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback)
  return InspectorSection(h, {
    title: 'Text',
    children: [
      FieldRow(h, {
        label: 'Text',
        children: h.textarea
          .value(String(properties.text ?? 'New Text'))
          .on('input', ({ value }) => onChange('text', value))
          .class('min-h-[58px] w-full resize-y bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'),
      }),
      FieldRow(h, {
        label: 'Font',
        children: h.select
          .value(String(properties.fontFamily ?? 'FolkPro'))
          .on('change', ({ value }) => onChange('fontFamily', value))
          .class(INPUT_CLASS)
          .children(fontFamilies.map((family) => h.option.key(family).attr('value', family).children(family))),
      }),
      FieldRow(h, { label: 'Size', children: RangedInput(h, { value: numberOr(properties.fontSize, 72), min: 8, max: 240, step: 1, onChange: (v) => onChange('fontSize', v) }) }),
      FieldRow(h, {
        label: 'Weight',
        children: h.select
          .value(String(properties.fontWeight ?? 700))
          .on('change', ({ value }) => onChange('fontWeight', Number(value)))
          .class(INPUT_CLASS)
          .children(FONT_WEIGHTS.map((weight) => h.option.key(String(weight)).attr('value', String(weight)).children(String(weight)))),
      }),
      FieldRow(h, {
        label: 'Color',
        children: h.input
          .attr('type', 'color')
          .value(String(properties.color ?? '#ffffff'))
          .on('input', ({ value }) => onChange('color', value))
          .class('h-6 w-full bg-[#222] border border-[#333] rounded-sm'),
      }),
      FieldRow(h, { label: 'Line', children: RangedInput(h, { value: numberOr(properties.lineHeight, 1), min: 0.5, max: 3, step: 0.05, onChange: (v) => onChange('lineHeight', v) }) }),
      FieldRow(h, {
        label: 'Spacing',
        children: RangedInput(h, { value: numberOr(properties.letterSpacing, 0), min: -20, max: 80, step: 0.5, onChange: (v) => onChange('letterSpacing', v) }),
      }),
      FieldRow(h, {
        label: 'Align',
        children: h.select
          .value(String(properties.textAlign ?? 'left'))
          .on('change', ({ value }) => onChange('textAlign', value))
          .class(INPUT_CLASS)
          .children(TEXT_ALIGNS.map((align) => h.option.key(align).attr('value', align).children(align))),
      }),
      FieldRow(h, {
        label: 'CSS',
        children: h.textarea
          .value(String(properties.customCss ?? ''))
          .on('input', ({ value }) => onChange('customCss', value))
          .attr('spellcheck', 'false')
          .attr('placeholder', 'text-shadow: 0 0 8px #fff;')
          .class('min-h-[120px] w-full resize-y bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'),
      }),
    ],
  })
}

/** An effect manifest's property: a slider, a text, a color, a checkbox or a select. */
export const ManifestPropertyField = <M>(h: Html.H<M>, options: { readonly schema: ManifestProperty; readonly value: unknown; readonly onChange: (next: unknown) => M }) => {
  const { schema, value, onChange } = options
  const current = value !== undefined && value !== '' ? value : schema.default
  switch (schema.type) {
    case 'number':
      return RangedInput(h, { value: Number(current ?? 0), step: schema.step ?? 0.01, min: schema.min ?? 0, max: schema.max ?? 1, onChange })
    case 'string':
      return h.input
        .attr('type', 'text')
        .value(String(current ?? ''))
        .on('input', ({ value: next }) => onChange(next))
        .class(INPUT_CLASS)
    case 'color': {
      const color = hexColor(current)
      return h.div.class('flex items-center gap-2 min-w-0').children(
        h.input
          .key('swatch')
          .attr('type', 'color')
          .value(color)
          .on('input', ({ value: next }) => onChange(next))
          .class('h-6 w-8 shrink-0 bg-transparent border border-[#333] rounded-sm cursor-pointer'),
        h.input
          .key('text')
          .attr('type', 'text')
          .value(String(current ?? color))
          .on('input', ({ value: next }) => onChange(next))
          .class('min-w-0 flex-1 bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'),
      )
    }
    case 'boolean':
      return h.input
        .attr('type', 'checkbox')
        .checked(Boolean(current))
        .on('change', ({ checked }) => onChange(checked))
        .class('accent-[#4a8fc2]')
    case 'enum':
      return h.select
        .value(String(current ?? schema.options[0]))
        .on('change', ({ value: next }) => onChange(next))
        .class(INPUT_CLASS)
        .children(schema.options.map((option) => h.option.key(option).attr('value', option).children(option)))
  }
}

const EVENT_SELECT_CLASS = 'bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'

/** The layer's event bindings: trigger, action and target per row. */
export const EventsSection = <M>(h: Html.H<M>, options: { readonly events: ReadonlyArray<EventBinding>; readonly onChange: (next: ReadonlyArray<EventBinding>) => M }) => {
  const { events, onChange } = options
  const replaceAt = (index: number, patch: Partial<EventBinding>) => onChange(events.map((event, i) => (i === index ? { ...event, ...patch } : event)))
  return InspectorSection(h, {
    title: 'Events',
    children: [
      events.length === 0 && h.div.key('empty').class('text-[10px] text-gray-600 italic px-1 mb-1').children('No events'),
      ...events.map((event, i) =>
        h.div
          .key(String(i))
          .class('flex items-center gap-1 mb-[3px]')
          .children(
            h.select
              .value(event.trigger)
              .on('change', ({ value }) => {
                const trigger = EVENT_TRIGGERS.find((t) => t === value)
                return trigger ? replaceAt(i, { trigger }) : undefined
              })
              .class(`${EVENT_SELECT_CLASS} flex-1 min-w-0`)
              .children(EVENT_TRIGGERS.map((t) => h.option.key(t).attr('value', t).children(t))),
            h.select
              .value(event.action)
              .on('change', ({ value }) => {
                const action = EVENT_ACTIONS.find((a) => a === value)
                return action ? replaceAt(i, { action }) : undefined
              })
              .class(`${EVENT_SELECT_CLASS} flex-1 min-w-0`)
              .children(EVENT_ACTIONS.map((a) => h.option.key(a).attr('value', a).children(a))),
            // Written on change (a blur or Enter), as the old field wrote on blur.
            h.input
              .attr('type', 'text')
              .attr('value', event.target ?? '')
              .attr('placeholder', 'target')
              .on('change', ({ value }) => replaceAt(i, { target: value }))
              .class(`${EVENT_SELECT_CLASS} flex-1 min-w-0`),
            h.button
              .on('click', onChange(events.filter((_, j) => j !== i)))
              .class('bg-transparent border-0 text-gray-500 hover:text-gray-300 cursor-pointer text-[12px] px-1 leading-none')
              .attr('title', 'Remove')
              .children('×'),
          ),
      ),
      h.button
        .key('add')
        .on('click', onChange([...events, { trigger: 'click', action: 'navigate', target: '' }]))
        .class(
          'bg-[#222] border border-[#333] text-gray-500 text-[10px] font-mono px-2 py-[3px] rounded-sm cursor-pointer hover:border-[#4a8fc2] hover:text-gray-300 transition-colors mt-1',
        )
        .children('+ Add event'),
    ],
  })
}

const MEDIA_DEFAULTS = { repeat_x: 1, repeat_y: 1, position_x: 0, position_y: 0, scale: 1, rotation: 0, speed: 1 } as const
type MediaKey = keyof typeof MEDIA_DEFAULTS
const MEDIA_FIELDS: ReadonlyArray<{ readonly key: MediaKey; readonly label: string; readonly round?: boolean }> = [
  { key: 'repeat_x', label: 'Repeat X', round: true },
  { key: 'repeat_y', label: 'Repeat Y', round: true },
  { key: 'position_x', label: 'Position X' },
  { key: 'position_y', label: 'Position Y' },
  { key: 'scale', label: 'Scale' },
  { key: 'rotation', label: 'Rotation' },
  { key: 'speed', label: 'Speed' },
]

/** A glyph group's slots: each slot's asset, appearance and media settings. */
export const SlotsSection = <M, R>(
  h: Html.H<M>,
  options: {
    readonly slots: ReadonlyArray<Slot>
    readonly assetSelect: (slot: Slot, index: number) => View.Content<M, R> | null
    readonly onAppearance: (index: number, key: string, value: unknown) => M
    readonly onProperty: (index: number, key: string, value: unknown) => M
  },
) =>
  options.slots.map((slot, i) => {
    const appearance = slot.appearance ?? {}
    const properties: Readonly<Record<string, number | undefined>> = slot.properties ?? {}
    return InspectorSection(h, {
      key: slot.id,
      title: `Slot: ${slot.id}`,
      children: [
        FieldRow(h, { label: 'Type', children: ReadonlyValue(h, slot.type) }),
        FieldRow(h, { label: 'Asset', children: options.assetSelect(slot, i) ?? ReadonlyValue(h, slot.asset) }),
        InspectorSection(h, {
          title: 'Appearance',
          children: [
            FieldRow(h, { label: 'Opacity', children: RangedInput(h, { value: appearance.opacity ?? 1, ...steps('opacity'), onChange: (v) => options.onAppearance(i, 'opacity', v) }) }),
            FieldRow(h, { label: 'Blend', children: BlendSelect(h, { value: appearance.blend ?? 'normal', onChange: (v) => options.onAppearance(i, 'blend', v) }) }),
            FieldRow(h, { label: 'Fit', children: FitSelect(h, { value: appearance.fit ?? 'cover', onChange: (v) => options.onAppearance(i, 'fit', v) }) }),
            FieldRow(h, { label: 'Hue', children: RangedInput(h, { value: appearance.hue ?? 0, ...steps('hue'), onChange: (v) => options.onAppearance(i, 'hue', v) }) }),
          ],
        }),
        InspectorSection(h, {
          title: 'Media',
          children: MEDIA_FIELDS.map(({ key, label, round }) =>
            FieldRow(h, {
              key,
              label,
              children: RangedInput(h, {
                value: properties[key] ?? MEDIA_DEFAULTS[key],
                ...steps(key),
                onChange: (v) => options.onProperty(i, key, round ? Math.round(v) : v),
              }),
            }),
          ),
        }),
      ],
    })
  })
