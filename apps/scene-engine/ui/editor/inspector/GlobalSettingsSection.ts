/**
 * The Global tab (the old GlobalSettingsSection): the project's
 * post-processing, grain and vignette. Each change goes to EditorProvider,
 * which shows it at once and writes the project 400 ms after the last one.
 */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { DEFAULT_POST_PROCESSING, normalizePostProcessing } from '@/lib/post-processing'
import type { PostProcessingSettings } from '@/types/scene'
import { CollapsibleSection, FieldRow, RangedInput } from '../components/inputs/fields'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'

const BLEND_OPTIONS = ['screen', 'overlay', 'soft-light', 'multiply', 'normal'] as const
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const SELECT_CLASS = 'w-full rounded-sm border border-[#333] bg-[#222] px-1 py-[3px] font-mono text-[11px] text-gray-300 outline-none focus:border-[#4a8fc2]'

const colorInputValue = (color: string) => (color.length === 4 ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}` : color)

const Group = Schema.Literals(['post', 'grain', 'vignette'])
type Group = typeof Group.Type

export const GlobalSettingsSectionModel = Schema.Struct({
  closed: Schema.Array(Group),
  /** The vignette color as typed, until it is a color or the field loses focus. */
  colorDraft: Schema.NullOr(Schema.String),
})

const Settings = Schema.Unknown

export const GlobalSettingsSectionMessage = UiSchema.TaggedEnum({
  ToggledGroup: { group: Group },
  EditedSettings: { settings: Settings },
  UpdatedColorDraft: { color: Schema.String },
  BlurredColorDraft: {},
  ClickedReset: {},
})

const checkbox = <M>(h: Html.H<M>, checked: boolean, onChange: (checked: boolean) => M) =>
  h.input
    .attr('type', 'checkbox')
    .checked(checked)
    .on('change', ({ checked: next }) => onChange(next))
    .class('accent-[#4a8fc2]')

export const GlobalSettingsSection = Html.component({
  name: 'GlobalSettingsSection',
  model: GlobalSettingsSectionModel,
  message: GlobalSettingsSectionMessage,
  reads: { provider: EditorProviderNoDeps },
}).make({
  init: () => ({ closed: [], colorDraft: null }),
  update: {
    ToggledGroup: ($, { group }) => $.evolve({ closed: (closed) => (closed.includes(group) ? closed.filter((g) => g !== group) : [...closed, group]) }),
    EditedSettings: ($, { settings }) =>
      $.send(EditorProviderNoDeps, EditorProviderMessage.EditedPostProcessing({ settings: normalizePostProcessing(settings) })),
    UpdatedColorDraft: ($, { color }) => {
      const drafted = $.evolve({ colorDraft: color })
      if (!HEX_COLOR.test(color)) return drafted
      const settings = normalizePostProcessing($.reads.provider.project?.postProcessing)
      return drafted.send(
        EditorProviderNoDeps,
        EditorProviderMessage.EditedPostProcessing({ settings: normalizePostProcessing({ ...settings, vignette: { ...settings.vignette, color } }) }),
      )
    },
    BlurredColorDraft: ($) => $.evolve({ colorDraft: null }),
    ClickedReset: ($) =>
      $.evolve({ colorDraft: null }).send(EditorProviderNoDeps, EditorProviderMessage.EditedPostProcessing({ settings: structuredClone(DEFAULT_POST_PROCESSING) })),
  },
  view: (h, model) => {
    const { project } = h.reads.provider
    if (!project) return h.p.class('px-1 py-2 text-[11px] italic text-gray-600').children('No project settings loaded.')
    const settings = normalizePostProcessing(project.postProcessing)
    const edit = (next: PostProcessingSettings) => GlobalSettingsSectionMessage.EditedSettings({ settings: next })
    const grain = (patch: Partial<PostProcessingSettings['grain']>) => edit({ ...settings, grain: { ...settings.grain, ...patch } })
    const vignette = (patch: Partial<PostProcessingSettings['vignette']>) => edit({ ...settings, vignette: { ...settings.vignette, ...patch } })
    const open = (group: Group) => !model.closed.includes(group)
    const toggle = (group: Group) => GlobalSettingsSectionMessage.ToggledGroup({ group })
    return h.div.class('border-b border-[#2f2f2f] pb-2 text-[12px] font-mono').children(
      CollapsibleSection(h, {
        title: 'Post-Processing',
        open: open('post'),
        onToggle: toggle('post'),
        children: [FieldRow(h, { label: 'Enabled', children: checkbox(h, settings.enabled, (enabled) => edit({ ...settings, enabled })) })],
      }),
      CollapsibleSection(h, {
        title: 'Grain',
        open: open('grain'),
        onToggle: toggle('grain'),
        children: [
          FieldRow(h, { label: 'Enable', children: checkbox(h, settings.grain.enabled, (enabled) => grain({ enabled })) }),
          FieldRow(h, { label: 'Intensity', children: RangedInput(h, { value: settings.grain.opacity, min: 0, max: 0.35, step: 0.005, onChange: (opacity) => grain({ opacity }) }) }),
          FieldRow(h, { label: 'Density', children: RangedInput(h, { value: settings.grain.frequency, min: 0.25, max: 1.6, step: 0.01, onChange: (frequency) => grain({ frequency }) }) }),
          FieldRow(h, { label: 'Contrast', children: RangedInput(h, { value: settings.grain.contrast, min: 0.55, max: 2.2, step: 0.01, onChange: (contrast) => grain({ contrast }) }) }),
          FieldRow(h, {
            label: 'Blend',
            children: h.select
              .value(settings.grain.blend)
              .on('change', ({ value }) => {
                const blend = BLEND_OPTIONS.find((option) => option === value)
                return blend ? grain({ blend }) : undefined
              })
              .class(SELECT_CLASS)
              .children(BLEND_OPTIONS.map((blend) => h.option.key(blend).attr('value', blend).children(blend))),
          }),
        ],
      }),
      CollapsibleSection(h, {
        title: 'Vignette',
        open: open('vignette'),
        onToggle: toggle('vignette'),
        children: [
          FieldRow(h, { label: 'Enable', children: checkbox(h, settings.vignette.enabled, (enabled) => vignette({ enabled })) }),
          FieldRow(h, { label: 'Intensity', children: RangedInput(h, { value: settings.vignette.intensity, min: 0, max: 1, step: 0.01, onChange: (intensity) => vignette({ intensity }) }) }),
          FieldRow(h, { label: 'Size', children: RangedInput(h, { value: settings.vignette.size, min: 0, max: 1, step: 0.01, onChange: (size) => vignette({ size }) }) }),
          FieldRow(h, {
            label: 'Color',
            children: h.div.class('flex min-w-0 items-center gap-2').children(
              h.input
                .key('swatch')
                .attr('type', 'color')
                .value(colorInputValue(settings.vignette.color))
                .on('input', ({ value }) => GlobalSettingsSectionMessage.UpdatedColorDraft({ color: value }))
                .class('h-6 w-8 shrink-0 cursor-pointer rounded-sm border border-[#333] bg-transparent'),
              h.input
                .key('text')
                .attr('type', 'text')
                .value(model.colorDraft ?? settings.vignette.color)
                .on('input', ({ value }) => GlobalSettingsSectionMessage.UpdatedColorDraft({ color: value }))
                .on('blur', GlobalSettingsSectionMessage.BlurredColorDraft())
                .class('min-w-0 flex-1 rounded-sm border border-[#333] bg-[#222] px-1 py-[3px] font-mono text-[11px] text-gray-300 outline-none focus:border-[#4a8fc2]'),
            ),
          }),
        ],
      }),
      h.button
        .attr('type', 'button')
        .on('click', GlobalSettingsSectionMessage.ClickedReset())
        .class('mt-2 cursor-pointer rounded-sm border border-[#333] bg-[#222] px-2 py-1 text-[11px] text-gray-300 hover:bg-[#2a2a2a] active:translate-y-px')
        .children('Reset to defaults'),
    )
  },
})
