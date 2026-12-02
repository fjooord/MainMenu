/**
 * The inspector column (the old InspectorPanel and SceneSettingsSection):
 * the Scene tab shows the scene's settings and the selected layer's form,
 * the Global tab the project's post-processing.
 */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { NUMERIC_PROPERTY_STEPS } from '@/lib/inspector-config'
import type { Appearance } from '@/types/scene'
import { CollapsibleSection, FieldRow, RangedInput } from '../components/inputs/fields'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { resolveLayer } from '../domain/scene-ops'
import { GlobalSettingsSection } from './GlobalSettingsSection'
import { LayerForm } from './LayerForm'

const Tab = Schema.Literals(['scene', 'global'])
type Tab = typeof Tab.Type
const TABS: ReadonlyArray<Tab> = ['scene', 'global']

export const InspectorPanelModel = Schema.Struct({ tab: Tab, sceneSettingsOpen: Schema.Boolean })

export const InspectorPanelMessage = UiSchema.TaggedEnum({
  ClickedTab: { tab: Tab },
  ToggledSceneSettings: {},
  UpdatedSceneName: { name: Schema.String },
  EditedSceneAppearance: { key: Schema.String, value: Schema.Number },
})

const steps = (key: string) => NUMERIC_PROPERTY_STEPS[key] ?? { min: 0, max: 1, step: 0.01 }

const Note = <M>(h: Html.H<M>, text: string) => h.p.class('text-gray-600 text-[11px] italic px-1 py-2').children(text)

export const InspectorPanel = Html.component({
  name: 'InspectorPanel',
  model: InspectorPanelModel,
  message: InspectorPanelMessage,
  reads: { provider: EditorProviderNoDeps },
}).make({
  init: () => ({ tab: 'scene', sceneSettingsOpen: false }),
  update: {
    // The old Scene Settings section unmounted with its tab, so it opens closed again.
    ClickedTab: ($, { tab }) => (tab === $.model.tab ? $.model : $.evolve({ tab, sceneSettingsOpen: false })),
    ToggledSceneSettings: ($) => $.evolve({ sceneSettingsOpen: (open) => !open }),
    UpdatedSceneName: ($, { name }) => $.send(EditorProviderNoDeps, EditorProviderMessage.EditedScene({ patch: { name } })),
    EditedSceneAppearance: ($, { key, value }) => {
      const appearance = ($.reads.provider.scene?.appearance ?? {}) as Appearance
      return $.send(EditorProviderNoDeps, EditorProviderMessage.EditedScene({ patch: { appearance: { ...appearance, [key]: value } } }))
    },
  },
  view: (h, model) => {
    const { scene, selectedPath } = h.reads.provider
    const appearance = (scene?.appearance ?? {}) as Appearance
    const appearanceField = (key: string) => (value: number) => InspectorPanelMessage.EditedSceneAppearance({ key, value })
    const content = !scene
      ? Note(h, 'Loading scene...')
      : !selectedPath
        ? Note(h, 'Select a layer to inspect.')
        : !resolveLayer(scene, selectedPath)
          ? Note(h, 'Selected path no longer resolves.')
          : LayerForm(h, { key: selectedPath, props: { path: selectedPath } })
    return h.section
      .class('bg-[#1e1e1e] overflow-auto p-2 pr-3')
      .attr('style', 'grid-area: inspector;')
      .children(
        h.h3.class('text-[13px] uppercase tracking-wide text-gray-100 font-bold mb-2').children('Inspector'),
        h.div.class('mb-2 flex border border-[#333] bg-[#1e1e1e] text-[11px] font-mono uppercase tracking-wide').children(
          TABS.map((tab) =>
            h.button
              .key(tab)
              .attr('type', 'button')
              .on('click', InspectorPanelMessage.ClickedTab({ tab }))
              .class(
                `flex-1 border-b-2 px-2 py-1.5 ${
                  model.tab === tab ? 'border-[#4a8fc2] bg-[#282828] text-gray-100' : 'border-transparent text-gray-500 hover:bg-[#242424] hover:text-gray-300'
                }`,
              )
              .children(tab),
          ),
        ),
        model.tab === 'scene'
          ? [
              scene &&
                h.div.key('scene-settings').class('mb-2 border-b border-[#2f2f2f] pb-2 text-[12px] font-mono').children(
                  CollapsibleSection(h, {
                    title: 'Scene Settings',
                    open: model.sceneSettingsOpen,
                    onToggle: InspectorPanelMessage.ToggledSceneSettings(),
                    children: [
                      FieldRow(h, {
                        label: 'Name',
                        children: h.input
                          .attr('type', 'text')
                          .value(scene.name ?? '')
                          .on('input', ({ value }) => InspectorPanelMessage.UpdatedSceneName({ name: value }))
                          .class('w-full rounded-sm border border-[#333] bg-[#222] px-1 py-[3px] font-mono text-[11px] text-gray-300 outline-none focus:border-[#4a8fc2]'),
                      }),
                      FieldRow(h, { label: 'ID', children: h.span.class('text-gray-300 truncate').children(scene.id) }),
                      FieldRow(h, { label: 'Stage', children: h.span.class('text-gray-300').children(`${scene.stage.width} x ${scene.stage.height}`) }),
                      FieldRow(h, { label: 'Opacity', children: RangedInput(h, { value: appearance.opacity ?? 1, ...steps('opacity'), onChange: appearanceField('opacity') }) }),
                      FieldRow(h, { label: 'Hue', children: RangedInput(h, { value: appearance.hue ?? 0, ...steps('hue'), onChange: appearanceField('hue') }) }),
                      FieldRow(h, {
                        label: 'Saturation',
                        children: RangedInput(h, { value: appearance.saturation ?? 1, min: 0, max: 2, step: 0.01, onChange: appearanceField('saturation') }),
                      }),
                    ],
                  }),
                ),
              content,
            ]
          : GlobalSettingsSection(h, {}),
      )
  },
})
