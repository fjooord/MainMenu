/**
 * The main-menu-system component's inspector (the old MainMenuConfigEditor):
 * the menu graph (menus, items, previews), the border, the item list, the
 * sidebar, the named themes and the input settings. The config lives in the
 * layer's `menu-config` property, or, until the first edit, in the file its
 * `config` property names. Every edit goes to EditorProvider. The editor
 * keeps only which menu, item and theme it shows, the menu id being typed,
 * and which subsections are open.
 */
import { Component, UiSchema } from '@effect/ui'
import type { View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { CollapsibleSection, FieldRow, RangedInput } from '../components/inputs/fields'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import {
  asMenuConfig,
  BUTTON_CLASS,
  cleanNumber,
  cleanString,
  cloneConfig,
  DEFAULT_AUDIO,
  DEFAULT_AUTHORING,
  DEFAULT_BACK_BUTTON,
  DEFAULT_CONFIG_URL,
  DEFAULT_LAYOUTS,
  DEFAULT_MENU_THEMING,
  DEFAULT_MOTION,
  DEFAULT_SHIELD_TEXT,
  DEFAULT_SIDE_PREVIEW,
  DEFAULT_STACK_TUNING,
  DEFAULT_THEMES,
  hexForInput,
  INPUT_CLASS,
  isRecord,
  itemName,
  layoutIds,
  layoutLabel,
  type MenuConfig,
  type MenuItem,
  type MenuLayout,
  type MenuNode,
  MOTION_EASING_OPTIONS,
  menuIds,
  normalizeConfig,
  normalizeId,
  normalizeLayout,
  normalizeMenu,
  optional,
  PREVIEW_OPTIONS,
  type PreviewLayout,
  previewContent,
  previewImageSource,
  previewRows,
  resolvedPreviewLayout,
  ROW_TEXT_ALIGN_OPTIONS,
  rowsFromText,
  themeIds,
  uniqueId,
} from '../domain/menu-config'
import { GetMenuConfig } from '../queries/GetMenuConfig'

export const MainMenuConfigEditorProps = Schema.Struct({ path: Schema.String, properties: Schema.Record(Schema.String, Schema.Unknown) })
type Props = typeof MainMenuConfigEditorProps.Type

export const MainMenuConfigEditorModel = Schema.Struct({
  selectedMenu: Schema.String,
  selectedItemIndex: Schema.Number,
  selectedTheme: Schema.String,
  /** The menu id as typed, until it is written or dropped. */
  draftMenuId: Schema.NullOr(Schema.String),
  /** Which sections and subsections the user opened or closed, by path. The rest show their default. */
  open: Schema.Record(Schema.String, Schema.Boolean),
})
type Model = typeof MainMenuConfigEditorModel.Type

const ItemField = Schema.Literals(['id', 'label', 'description', 'caption', 'theme', 'enter'])
type ItemField = typeof ItemField.Type

export const MainMenuConfigEditorMessage = UiSchema.TaggedEnum({
  ToggledSection: { id: Schema.String, byDefault: Schema.Boolean },
  EditedSystemProperty: { key: Schema.String, value: Schema.Unknown },
  EditedMenuTheming: { key: Schema.String, value: Schema.Unknown },
  EditedLayoutField: { layoutId: Schema.String, key: Schema.String, value: Schema.Number },
  EditedLayoutRowX: { layoutId: Schema.String, index: Schema.Number, value: Schema.Number },
  EditedThemeField: { key: Schema.String, value: Schema.String },
  PickedTheme: { themeId: Schema.String },
  ClickedAddTheme: {},
  PickedInitialMenu: { menuId: Schema.String },
  PickedEditingMenu: { menuId: Schema.String },
  ClickedAddMenu: {},
  ClickedDeleteMenu: {},
  UpdatedMenuIdDraft: { value: Schema.String },
  PressedKeyInMenuId: { key: Schema.String },
  BlurredMenuId: {},
  EditedMenuField: { key: Schema.Literals(['title', 'theme', 'layout']), value: Schema.String },
  PickedItem: { index: Schema.Number },
  ClickedAddItem: {},
  ClickedMoveItem: { delta: Schema.Number },
  ClickedDeleteItem: {},
  EditedItemField: { field: ItemField, value: Schema.String },
  ClickedCreateChild: {},
  ClickedOpenChild: { menuId: Schema.String },
  PickedPreviewType: { type: Schema.String },
  EditedPreviewRows: { text: Schema.String },
  EditedPreviewImage: { src: Schema.String },
  EditedPreviewToggle: { field: Schema.Literals(['label', 'value']), value: Schema.String },
  EditedPreviewLayout: { key: Schema.Literals(['x', 'y', 'scale', 'rotation', 'opacity']), value: Schema.Number },
})
type Message = typeof MainMenuConfigEditorMessage.Type

// ---------------------------------------------------------------------------
// What the editor shows, from the props, the Model and the loaded file
// ---------------------------------------------------------------------------

const derive = (props: Props, model: Model, loaded: unknown) => {
  const inline = asMenuConfig(props.properties['menu-config'])
  const config = normalizeConfig(inline ?? asMenuConfig(loaded))
  const menus = config.menus ?? {}
  const ids = menuIds(config)
  const activeMenuId = menus[model.selectedMenu] ? model.selectedMenu : (ids[0] ?? 'main')
  const menu = menus[activeMenuId] ?? normalizeMenu(null, activeMenuId)
  const items = Array.isArray(menu.items) ? menu.items : []
  const itemIndex = Math.max(0, Math.min(model.selectedItemIndex, Math.max(0, items.length - 1)))
  const themes = config.themes ?? DEFAULT_THEMES
  const themeOptions = themeIds(config)
  const activeThemeId = themes[model.selectedTheme] ? model.selectedTheme : (themeOptions[0] ?? 'blue')
  return { config, menus, ids, activeMenuId, menu, items, itemIndex, selectedItem: items[itemIndex], themes, themeOptions, activeThemeId }
}

const MainMenuConfigEditorDef = Html.component({
  name: 'MainMenuConfigEditor',
  props: MainMenuConfigEditorProps,
  model: MainMenuConfigEditorModel,
  message: MainMenuConfigEditorMessage,
  reads: { provider: EditorProviderNoDeps },
  queries: {
    config: {
      query: GetMenuConfig,
      args: ({ props }) => (asMenuConfig(props.properties['menu-config']) ? undefined : { url: cleanString(props.properties.config, DEFAULT_CONFIG_URL) }),
    },
  },
})

const loadedOf = (result: AsyncResult.AsyncResult<unknown, unknown>) => (AsyncResult.isSuccess(result) ? result.value : null)

const propertyEdit = (path: string, key: string, value: unknown) => EditorProviderMessage.EditedLayerProperty({ path, key: `properties.${key}`, value })

/** The edit that writes the config after `mutate` changes a copy of it. */
const configEdit = (path: string, config: MenuConfig, mutate: (next: MenuConfig) => void) => {
  const next = cloneConfig(config)
  mutate(next)
  return propertyEdit(path, 'menu-config', normalizeConfig(next))
}

const NEW_MENU_ITEMS = (): Array<MenuItem> => [{ id: 'new-item', label: 'New Item', description: '', preview: { type: 'rows', rows: [] } }]

/** The Model fields that show `menuId`. Its canvas preview is the `initial-menu` property. */
const showMenu = (menuId: string) => ({ selectedMenu: menuId, selectedItemIndex: 0, draftMenuId: null })

/** Writes the typed menu id: the menu and every link to it move to the new id. */
const commitMenuId = MainMenuConfigEditorDef.update(($) => {
  const draft = $.model.draftMenuId
  if (draft === null) return $.model
  const { config, menus, activeMenuId } = derive($.props, $.model, loadedOf($.queries.config))
  const nextId = normalizeId(draft, activeMenuId)
  if (nextId === activeMenuId || menus[nextId]) return $.evolve({ draftMenuId: null })
  return $.evolve(showMenu(nextId))
    .send(
      EditorProviderNoDeps,
      configEdit($.props.path, config, (next) => {
        if (!next.menus?.[activeMenuId]) return
        next.menus[nextId] = next.menus[activeMenuId]
        delete next.menus[activeMenuId]
        if (next.initial === activeMenuId) next.initial = nextId
        Object.values(next.menus).forEach((entry) => {
          entry.items?.forEach((item) => {
            if (item.enter === activeMenuId) item.enter = nextId
          })
        })
      }),
    )
    .send(EditorProviderNoDeps, propertyEdit($.props.path, 'initial-menu', nextId))
})

const SmallButton = <M>(h: Html.H<M>, options: { readonly onClick: M; readonly disabled?: boolean; readonly children: string }) =>
  h.button
    .attr('type', 'button')
    .on('click', options.onClick)
    .disabled(options.disabled ?? false)
    .class(BUTTON_CLASS)
    .children(options.children)

const TextInput = <M>(h: Html.H<M>, options: { readonly value: string; readonly onChange: (value: string) => M }) =>
  h.input
    .attr('type', 'text')
    .value(options.value)
    .on('input', ({ value }) => options.onChange(value))
    .class(INPUT_CLASS)

const SelectInput = <M>(
  h: Html.H<M>,
  options: {
    readonly value: string
    readonly onChange: (value: string) => M
    readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>
  },
) =>
  h.select
    .value(options.value)
    .on('change', ({ value }) => options.onChange(value))
    .class(INPUT_CLASS)
    .children(options.options.map((option) => h.option.key(option.value).attr('value', option.value).children(option.label)))

const AudioAssetSelect = <M>(h: Html.H<M>, options: { readonly value: string; readonly options: ReadonlyArray<string>; readonly onChange: (value: string) => M }) => {
  const ids = options.value && !options.options.includes(options.value) ? [options.value, ...options.options] : options.options
  return SelectInput(h, { value: options.value, onChange: options.onChange, options: [{ value: '', label: 'None' }, ...ids.map((id) => ({ value: id, label: id }))] })
}

const ColorInput = <M>(h: Html.H<M>, options: { readonly value: string; readonly onChange: (value: string) => M }) =>
  h.div.class('flex items-center gap-1.5 min-w-0').children(
    h.input
      .key('swatch')
      .attr('type', 'color')
      .value(hexForInput(options.value))
      .on('input', ({ value }) => options.onChange(value))
      .class('h-6 w-8 shrink-0 bg-transparent border border-[#333] rounded-sm cursor-pointer'),
    h.input
      .key('text')
      .attr('type', 'text')
      .value(options.value)
      .on('input', ({ value }) => options.onChange(value))
      .class(INPUT_CLASS),
  )

const Checkbox = <M>(h: Html.H<M>, options: { readonly checked: boolean; readonly onChange: (checked: boolean) => M }) =>
  h.input
    .attr('type', 'checkbox')
    .checked(options.checked)
    .on('change', ({ checked }) => options.onChange(checked))
    .class('accent-[#4a8fc2]')

const CheckLabel = <M>(h: Html.H<M>, options: { readonly checked: boolean; readonly onChange: (checked: boolean) => M; readonly text: string }) =>
  h.label.class('flex items-center gap-2 text-xs').children(
    h.input
      .attr('type', 'checkbox')
      .checked(options.checked)
      .on('change', ({ checked }) => options.onChange(checked)),
    options.text,
  )

const M = MainMenuConfigEditorMessage

export const MainMenuConfigEditorNoDeps = MainMenuConfigEditorDef.make({
  init: ($) => ({
    selectedMenu: cleanString($.props.properties['initial-menu'], 'main'),
    selectedItemIndex: 0,
    selectedTheme: 'blue',
    draftMenuId: null,
    open: {},
  }),
  update: ($, message) => {
    const path = $.props.path
    const d = derive($.props, $.model, loadedOf($.queries.config))
    const write = (mutate: (next: MenuConfig) => void) => configEdit(path, d.config, mutate)
    const edit = (mutate: (next: MenuConfig) => void) => $.send(EditorProviderNoDeps, write(mutate))
    const property = (key: string, value: unknown) => $.send(EditorProviderNoDeps, propertyEdit(path, key, value))
    const editItem = (mutate: (item: MenuItem) => void) =>
      edit((next) => {
        const target = next.menus?.[d.activeMenuId]
        if (!target) return
        const items = Array.isArray(target.items) ? target.items : []
        const item = items[d.itemIndex]
        if (!item) return
        mutate(item)
        target.items = items
      })
    switch (message._tag) {
      case 'ToggledSection':
        return $.evolve({ open: (open) => ({ ...open, [message.id]: !(open[message.id] ?? message.byDefault) }) })
      case 'EditedSystemProperty':
        return property(message.key, message.value)
      case 'EditedMenuTheming':
        return edit((next) => {
          next.menuTheming = { ...DEFAULT_MENU_THEMING, ...(isRecord(next.menuTheming) ? next.menuTheming : {}), [message.key]: message.value as string | number }
        })
      case 'EditedLayoutField':
        return edit((next) => {
          if (!next.layouts) next.layouts = {}
          next.layouts[message.layoutId] = { ...(DEFAULT_LAYOUTS[message.layoutId] ?? {}), ...(next.layouts[message.layoutId] ?? {}), [message.key]: message.value }
        })
      case 'EditedLayoutRowX':
        return edit((next) => {
          if (!next.layouts) next.layouts = {}
          const current = normalizeLayout(next.layouts[message.layoutId] ?? DEFAULT_LAYOUTS[message.layoutId], message.layoutId)
          const rowX = [...(current.rowX ?? [])]
          rowX[message.index] = message.value
          next.layouts[message.layoutId] = { ...current, rowX }
        })
      case 'EditedThemeField':
        return edit((next) => {
          if (!next.themes) next.themes = {}
          next.themes[d.activeThemeId] = { ...(DEFAULT_THEMES[d.activeThemeId] ?? {}), ...(next.themes[d.activeThemeId] ?? {}), [message.key]: message.value }
        })
      case 'PickedTheme':
        return $.evolve({ selectedTheme: message.themeId })
      case 'ClickedAddTheme': {
        const nextId = uniqueId('theme', d.themeOptions)
        return $.evolve({ selectedTheme: nextId }).send(
          EditorProviderNoDeps,
          write((next) => {
            if (!next.themes) next.themes = {}
            next.themes[nextId] = { ...DEFAULT_THEMES.blue }
          }),
        )
      }
      case 'PickedInitialMenu':
        return $.evolve(showMenu(message.menuId))
          .send(
            EditorProviderNoDeps,
            write((next) => {
              next.initial = message.menuId
            }),
          )
          .send(EditorProviderNoDeps, propertyEdit(path, 'initial-menu', message.menuId))
      case 'PickedEditingMenu':
      case 'ClickedOpenChild':
        return $.evolve(showMenu(message.menuId)).send(EditorProviderNoDeps, propertyEdit(path, 'initial-menu', message.menuId))
      case 'ClickedAddMenu': {
        const nextId = uniqueId('new-menu', d.ids)
        return $.evolve(showMenu(nextId))
          .send(
            EditorProviderNoDeps,
            write((next) => {
              if (!next.menus) next.menus = {}
              next.menus[nextId] = { title: 'New Menu', theme: d.menu.theme ?? 'blue', layout: 'left-stack-4', items: NEW_MENU_ITEMS() }
            }),
          )
          .send(EditorProviderNoDeps, propertyEdit(path, 'initial-menu', nextId))
      }
      case 'ClickedDeleteMenu': {
        if (d.ids.length <= 1) return $.model
        const fallback = d.ids.find((id) => id !== d.activeMenuId) ?? d.ids[0] ?? 'main'
        return $.evolve(showMenu(fallback))
          .send(
            EditorProviderNoDeps,
            write((next) => {
              if (!next.menus) return
              delete next.menus[d.activeMenuId]
              if (next.initial === d.activeMenuId) next.initial = fallback
              Object.values(next.menus).forEach((entry) => {
                entry.items?.forEach((item) => {
                  if (item.enter === d.activeMenuId) item.enter = undefined
                })
              })
            }),
          )
          .send(EditorProviderNoDeps, propertyEdit(path, 'initial-menu', fallback))
      }
      case 'UpdatedMenuIdDraft':
        return $.evolve({ draftMenuId: message.value })
      case 'PressedKeyInMenuId':
        return message.key === 'Enter' ? commitMenuId($, M.BlurredMenuId()) : message.key === 'Escape' ? $.evolve({ draftMenuId: null }) : $.model
      case 'BlurredMenuId':
        return commitMenuId($, message)
      case 'EditedMenuField':
        return edit((next) => {
          const target: MenuNode | undefined = next.menus?.[d.activeMenuId]
          if (target) target[message.key] = message.value
        })
      case 'PickedItem':
        return $.evolve({ selectedItemIndex: message.index })
      case 'ClickedAddItem':
        return $.evolve({ selectedItemIndex: d.items.length }).send(
          EditorProviderNoDeps,
          write((next) => {
            const target = next.menus?.[d.activeMenuId]
            if (!target) return
            const items = Array.isArray(target.items) ? target.items : []
            items.push({ id: uniqueId('new-item', items.map((item) => item.id ?? '')), label: 'New Item', description: '', preview: { type: 'rows', rows: [] } })
            target.items = items
          }),
        )
      case 'ClickedMoveItem': {
        const nextIndex = d.itemIndex + message.delta
        if (!d.selectedItem || nextIndex < 0 || nextIndex >= d.items.length) return $.model
        return $.evolve({ selectedItemIndex: nextIndex }).send(
          EditorProviderNoDeps,
          write((next) => {
            const target = next.menus?.[d.activeMenuId]
            if (!target || !Array.isArray(target.items)) return
            const [item] = target.items.splice(d.itemIndex, 1)
            if (item) target.items.splice(nextIndex, 0, item)
          }),
        )
      }
      case 'ClickedDeleteItem':
        if (!d.selectedItem) return $.model
        return $.evolve({ selectedItemIndex: Math.max(0, d.itemIndex - 1) }).send(
          EditorProviderNoDeps,
          write((next) => {
            const target = next.menus?.[d.activeMenuId]
            if (!target || !Array.isArray(target.items)) return
            target.items.splice(d.itemIndex, 1)
          }),
        )
      case 'EditedItemField': {
        const { field, value } = message
        return editItem((item) => {
          if (field === 'id') item.id = normalizeId(value, item.id ?? `item-${d.itemIndex + 1}`)
          else if (field === 'label' || field === 'description') item[field] = value
          else item[field] = optional(value)
        })
      }
      case 'ClickedCreateChild': {
        const selected = d.selectedItem
        if (!selected) return $.model
        const nextId = uniqueId(selected.label || 'child-menu', d.ids)
        return $.evolve(showMenu(nextId))
          .send(
            EditorProviderNoDeps,
            write((next) => {
              if (!next.menus) next.menus = {}
              next.menus[nextId] = {
                title: selected.label || 'New Menu',
                theme: selected.theme || d.menu.theme || 'blue',
                layout: 'left-stack-4',
                items: NEW_MENU_ITEMS(),
              }
              const item = next.menus[d.activeMenuId]?.items?.[d.itemIndex]
              if (item) item.enter = nextId
            }),
          )
          .send(EditorProviderNoDeps, propertyEdit(path, 'initial-menu', nextId))
      }
      case 'PickedPreviewType': {
        const { type } = message
        return editItem((item) => {
          const current = previewContent(item.preview)
          const layout = isRecord(current.layout) ? (current.layout as PreviewLayout) : undefined
          if (type === 'rows') item.preview = { type, rows: previewRows(current), ...(layout ? { layout } : {}) }
          else if (type === 'image') item.preview = { type, src: previewImageSource(current), ...(layout ? { layout } : {}) }
          else if (type === 'toggles') item.preview = { type, label: current.label ?? item.label ?? 'Option', value: current.value ?? 'ON', ...(layout ? { layout } : {}) }
          else item.preview = { type, ...(layout ? { layout } : {}) }
        })
      }
      case 'EditedPreviewRows':
        return editItem((item) => {
          item.preview = { ...previewContent(item.preview), type: 'rows', rows: rowsFromText(message.text) }
        })
      case 'EditedPreviewImage':
        return editItem((item) => {
          item.preview = { ...previewContent(item.preview), type: 'image', src: message.src }
        })
      case 'EditedPreviewToggle':
        return editItem((item) => {
          item.preview = { ...previewContent(item.preview), type: 'toggles', [message.field]: message.value }
        })
      case 'EditedPreviewLayout':
        return editItem((item) => {
          const current = previewContent(item.preview)
          const layout: PreviewLayout = { ...(isRecord(current.layout) ? (current.layout as PreviewLayout) : {}), [message.key]: message.value }
          if (message.key === 'scale') {
            delete layout.scaleX
            delete layout.scaleY
          }
          item.preview = { ...current, layout }
        })
    }
  },
  view: (h, model) => {
    const { properties } = h.props
    const result = h.queries.config
    const loadError = AsyncResult.isFailure(result) ? 'Unable to load config' : null
    const hasInline = asMenuConfig(properties['menu-config']) !== null
    const isOpen = (id: string, byDefault: boolean) => model.open[id] ?? byDefault
    const Section = <C extends View.Children<Message>>(title: string, byDefault: boolean, children: C) =>
      CollapsibleSection(h, { title, open: isOpen(title, byDefault), onToggle: M.ToggledSection({ id: title, byDefault }), children })
    const Sub = <C extends View.Children<Message>>(id: string, title: string, byDefault: boolean, children: C) => {
      const open = isOpen(id, byDefault)
      return h.div
        .key(id)
        .class('mt-1.5 rounded-sm border border-[#333] bg-[#191919]')
        .children(
          h.button
            .attr('type', 'button')
            .on('click', M.ToggledSection({ id, byDefault }))
            .attr('aria-expanded', open ? 'true' : 'false')
            .class('flex w-full items-center gap-1 bg-[#242424] px-2 py-1 text-left text-[11px] font-semibold text-gray-300 hover:bg-[#2b2b2b]')
            .children(h.span.class('w-3 shrink-0 text-gray-500').children(open ? 'v' : '>'), h.span.class('min-w-0 flex-1 truncate').children(title)),
          open && h.div.class('px-2 py-1.5').children(children),
        )
    }
    const Row = <C extends View.Content<Message, never>>(label: string, child: C) => FieldRow(h, { label, children: child })

    if (!hasInline && !AsyncResult.isSuccess(result) && !loadError) {
      return Section('Authoring Context', true, [h.p.class('px-1 py-1 text-[11px] text-gray-500').children('Loading menu data...')])
    }

    const { config, ids, activeMenuId, menu, items, itemIndex, selectedItem, themes, themeOptions, activeThemeId } = derive(h.props, model, loadedOf(result))
    const configUrl = cleanString(properties.config, DEFAULT_CONFIG_URL)
    const layouts = config.layouts ?? DEFAULT_LAYOUTS
    const layoutOptions = layoutIds(config)
    const menuTheming = config.menuTheming ?? DEFAULT_MENU_THEMING
    const activeTheme = themes[activeThemeId] ?? DEFAULT_THEMES.blue ?? {}
    const registry = h.reads.provider.registry
    const audioOptions = Object.entries(registry ?? {})
      .filter(([, entry]) => entry?.type === 'audio')
      .map(([id]) => id)
      .sort((a, b) => a.localeCompare(b))

    const updateSystemProperty = (key: string, value: unknown) => M.EditedSystemProperty({ key, value })
    const updateMenuThemingField = (key: string, value: unknown) => M.EditedMenuTheming({ key, value })
    const updateLayoutField = (layoutId: string, key: keyof MenuLayout, value: number) => M.EditedLayoutField({ layoutId, key, value })
    const updateLayoutRowX = (layoutId: string, index: number, value: number) => M.EditedLayoutRowX({ layoutId, index, value })
    const updateThemeField = (key: string, value: string) => M.EditedThemeField({ key, value })

    const menuThemingString = (key: string) => String(menuTheming[key] ?? DEFAULT_MENU_THEMING[key] ?? '')
    const menuThemingTextAlign = ROW_TEXT_ALIGN_OPTIONS.some((option) => option.value === menuThemingString('rowTextAlign'))
      ? menuThemingString('rowTextAlign')
      : 'center'
    const menuThemingNumber = (key: string) => {
      const value = Number(menuTheming[key] ?? DEFAULT_MENU_THEMING[key] ?? 0)
      return Number.isFinite(value) ? value : 0
    }
    const systemString = (key: string, fallback: string) => cleanString(properties[key], fallback)
    const systemNumber = (key: string, fallback: number) => {
      const value = Number(properties[key] ?? fallback)
      return Number.isFinite(value) ? value : fallback
    }
    const systemBoolean = (key: string, fallback: boolean) => {
      const value = properties[key]
      return typeof value === 'boolean' ? value : fallback
    }
    const layoutForEditor = (layoutId: string): MenuLayout => layouts[layoutId] ?? DEFAULT_LAYOUTS[layoutId] ?? { label: layoutId, itemCount: 5 }
    const layoutRowCount = (layoutId: string) => Math.max(1, Math.min(5, Math.round(cleanNumber(layoutForEditor(layoutId).itemCount, 5))))
    const layoutNumber = (layoutId: string, key: keyof MenuLayout, fallback: number) => cleanNumber(layoutForEditor(layoutId)[key], fallback)
    const layoutRowX = (layoutId: string, index: number) => cleanNumber(layoutForEditor(layoutId).rowX?.[index], DEFAULT_LAYOUTS[layoutId]?.rowX?.[index] ?? 0)
    const selectedPreview = selectedItem ? previewContent(selectedItem.preview) : { type: 'empty' }
    const selectedPreviewLayout = resolvedPreviewLayout(selectedPreview)
    const selectedPreviewRows = previewRows(selectedPreview)
    const sideContentYFallback = selectedPreviewRows.length > 3 ? 404 : DEFAULT_SIDE_PREVIEW.sideContentY
    const sideLineHeightFallback = selectedPreviewRows.length > 4 ? 54 : DEFAULT_SIDE_PREVIEW.sideLineHeight
    const idOptions = ids.map((id) => ({ value: id, label: id }))
    const themeChoices = themeOptions.map((id) => ({ value: id, label: id }))
    const previewType = selectedPreview.type ?? 'empty'

    return h.div.children(
      Section('Menu Graph', true, [
        loadError && h.p.class('mb-1.5 rounded-sm border border-[#6e3a3a] bg-[#2a1717] px-2 py-1 text-[11px] text-[#ffb8b8]').children(loadError),
        Sub('Menu Graph/Authoring', 'Authoring', true, [
          Row('Initial', SelectInput(h, { value: config.initial ?? activeMenuId, onChange: (value) => M.PickedInitialMenu({ menuId: value }), options: idOptions })),
          Row('Editing', SelectInput(h, { value: activeMenuId, onChange: (value) => M.PickedEditingMenu({ menuId: value }), options: idOptions })),
          Row('Config URL', TextInput(h, { value: configUrl, onChange: (value) => updateSystemProperty('config', value) })),
          Row(
            'Start Row',
            RangedInput(h, {
              value: systemNumber('initial-selected-index', DEFAULT_AUTHORING.initialSelectedIndex),
              min: 1,
              max: 5,
              step: 1,
              onChange: (value) => updateSystemProperty('initial-selected-index', Math.round(value)),
            }),
          ),
        ]),
        Sub('Menu Graph/Selected Menu', 'Selected Menu', true, [
          h.div
            .class('mb-1.5 flex gap-1.5')
            .children(
              SmallButton(h, { onClick: M.ClickedAddMenu(), children: 'Add Menu' }),
              SmallButton(h, { onClick: M.ClickedDeleteMenu(), disabled: ids.length <= 1, children: 'Delete' }),
            ),
          Row(
            'Menu ID',
            h.input
              .attr('type', 'text')
              .value(model.draftMenuId ?? activeMenuId)
              .on('input', ({ value }) => M.UpdatedMenuIdDraft({ value }))
              .on('blur', M.BlurredMenuId())
              .on('keydown', ({ key }) => (key === 'Enter' || key === 'Escape' ? M.PressedKeyInMenuId({ key }) : undefined))
              .class(INPUT_CLASS),
          ),
          Row('Title', TextInput(h, { value: menu.title ?? '', onChange: (value) => M.EditedMenuField({ key: 'title', value }) })),
          Row('Theme', SelectInput(h, { value: menu.theme ?? 'blue', onChange: (value) => M.EditedMenuField({ key: 'theme', value }), options: themeChoices })),
          Row(
            'Layout',
            SelectInput(h, {
              value: menu.layout ?? 'left-stack-4',
              onChange: (value) => M.EditedMenuField({ key: 'layout', value }),
              options: layoutOptions.map((id) => ({ value: id, label: layoutLabel(config, id) })),
            }),
          ),
          Sub('Menu Graph/Selected Menu/Items', 'Items', true, [
            Row(
              'Item',
              h.select
                .value(String(itemIndex))
                .on('change', ({ value }) => M.PickedItem({ index: Number(value) }))
                .class(INPUT_CLASS)
                .children(
                  items.length === 0
                    ? h.option.key('none').attr('value', '0').children('No items')
                    : items.map((entry, index) =>
                        h.option
                          .key(`${entry.id ?? 'item'}-${index}`)
                          .attr('value', String(index))
                          .children(`${index + 1}`, '. ', itemName(entry, index)),
                      ),
                ),
            ),
            h.div
              .class('mb-1.5 flex flex-wrap gap-1.5')
              .children(
                SmallButton(h, { onClick: M.ClickedAddItem(), children: 'Add' }),
                SmallButton(h, { onClick: M.ClickedMoveItem({ delta: -1 }), disabled: !selectedItem || itemIndex === 0, children: 'Up' }),
                SmallButton(h, { onClick: M.ClickedMoveItem({ delta: 1 }), disabled: !selectedItem || itemIndex >= items.length - 1, children: 'Down' }),
                SmallButton(h, { onClick: M.ClickedDeleteItem(), disabled: !selectedItem, children: 'Delete' }),
              ),
            ...(selectedItem
              ? [
                  Sub('Menu Graph/Selected Menu/Items/Row Content', 'Row Content', true, [
                    Row('Item ID', TextInput(h, { value: selectedItem.id ?? '', onChange: (value) => M.EditedItemField({ field: 'id', value }) })),
                    Row('Label', TextInput(h, { value: selectedItem.label ?? '', onChange: (value) => M.EditedItemField({ field: 'label', value }) })),
                    Row('Desc', TextInput(h, { value: selectedItem.description ?? '', onChange: (value) => M.EditedItemField({ field: 'description', value }) })),
                    Row('Caption', TextInput(h, { value: selectedItem.caption ?? '', onChange: (value) => M.EditedItemField({ field: 'caption', value }) })),
                  ]),
                  Sub('Menu Graph/Selected Menu/Items/Presentation', 'Presentation', false, [
                    Row(
                      'Theme',
                      SelectInput(h, {
                        value: selectedItem.theme ?? '',
                        onChange: (value) => M.EditedItemField({ field: 'theme', value }),
                        options: [{ value: '', label: 'Menu theme' }, ...themeChoices],
                      }),
                    ),
                    Row(
                      'Enter',
                      SelectInput(h, {
                        value: selectedItem.enter ?? '',
                        onChange: (value) => M.EditedItemField({ field: 'enter', value }),
                        options: [{ value: '', label: 'None' }, ...idOptions],
                      }),
                    ),
                    h.div
                      .class('mb-1.5 flex gap-1.5')
                      .children(
                        SmallButton(h, { onClick: M.ClickedCreateChild(), children: 'Create Child' }),
                        selectedItem.enter && SmallButton(h, { onClick: M.ClickedOpenChild({ menuId: selectedItem.enter }), children: 'Open Child' }),
                      ),
                  ]),
                  Sub('Menu Graph/Selected Menu/Items/Sidebar Preview', 'Sidebar Preview', true, [
                    Row('Preview', SelectInput(h, { value: previewType, onChange: (value) => M.PickedPreviewType({ type: value }), options: PREVIEW_OPTIONS })),
                    previewType === 'rows' &&
                      Row(
                        'Rows',
                        h.textarea
                          .value(previewRows(selectedPreview).join('\n'))
                          .on('input', ({ value }) => M.EditedPreviewRows({ text: value }))
                          .attr('rows', '4')
                          .class(`${INPUT_CLASS} resize-y leading-snug`),
                      ),
                    previewType === 'image' &&
                      Row('Image', TextInput(h, { value: previewImageSource(selectedPreview), onChange: (value) => M.EditedPreviewImage({ src: value }) })),
                    previewType === 'toggles' &&
                      Row('Toggle', TextInput(h, { value: selectedPreview.label ?? '', onChange: (value) => M.EditedPreviewToggle({ field: 'label', value }) })),
                    previewType === 'toggles' &&
                      Row('Value', TextInput(h, { value: selectedPreview.value ?? '', onChange: (value) => M.EditedPreviewToggle({ field: 'value', value }) })),
                    !['empty', 'rows'].includes(previewType) &&
                      Sub('Menu Graph/Selected Menu/Items/Sidebar Preview/Object Layout', 'Object Layout', true, [
                        Row('X', RangedInput(h, { value: selectedPreviewLayout.x, min: -400, max: 1600, step: 1, onChange: (value) => M.EditedPreviewLayout({ key: 'x', value }) })),
                        Row('Y', RangedInput(h, { value: selectedPreviewLayout.y, min: -400, max: 1200, step: 1, onChange: (value) => M.EditedPreviewLayout({ key: 'y', value }) })),
                        Row('Scale', RangedInput(h, { value: selectedPreviewLayout.scale, min: 0.05, max: 4, step: 0.01, onChange: (value) => M.EditedPreviewLayout({ key: 'scale', value }) })),
                        previewType === 'image' &&
                          Row(
                            'Rotation',
                            RangedInput(h, { value: selectedPreviewLayout.rotation, min: -180, max: 180, step: 0.5, onChange: (value) => M.EditedPreviewLayout({ key: 'rotation', value }) }),
                          ),
                        previewType === 'image' &&
                          Row('Opacity', RangedInput(h, { value: selectedPreviewLayout.opacity, min: 0, max: 1, step: 0.01, onChange: (value) => M.EditedPreviewLayout({ key: 'opacity', value }) })),
                      ]),
                  ]),
                ]
              : []),
          ]),
        ]),
      ]),

      Section('Menu Border', false, [
        Sub('Menu Border/Frame', 'Frame', true, [
          Sub('Menu Border/Frame/Motion', 'Motion', false, [
          Row('Color Fade', RangedInput(h, { value: systemNumber('theme-transition-ms', DEFAULT_MOTION.themeTransitionMs), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('theme-transition-ms', value) })),
        ]),
      ]),
        Sub('Menu Border/Title', 'Title', true, [
          Sub('Menu Border/Title/Geometry', 'Geometry', true, [
          Row('Box X', RangedInput(h, { value: systemNumber('title-x', DEFAULT_SHIELD_TEXT.titleX), min: 0, max: 1440, step: 1, onChange: (value) => updateSystemProperty('title-x', value) })),
          Row('Center Y', RangedInput(h, { value: systemNumber('title-y', DEFAULT_SHIELD_TEXT.titleY), min: 0, max: 1080, step: 1, onChange: (value) => updateSystemProperty('title-y', value) })),
          Row('Box Width', RangedInput(h, { value: systemNumber('title-box-width', DEFAULT_SHIELD_TEXT.titleBoxWidth), min: 80, max: 900, step: 1, onChange: (value) => updateSystemProperty('title-box-width', value) })),
          Row('Box Height', RangedInput(h, { value: systemNumber('title-box-height', DEFAULT_SHIELD_TEXT.titleBoxHeight), min: 24, max: 220, step: 1, onChange: (value) => updateSystemProperty('title-box-height', value) })),
          Row('Pad X', RangedInput(h, { value: systemNumber('title-fit-padding-x', DEFAULT_SHIELD_TEXT.titleFitPaddingX), min: 0, max: 120, step: 1, onChange: (value) => updateSystemProperty('title-fit-padding-x', value) })),
          Row('Pad Y', RangedInput(h, { value: systemNumber('title-fit-padding-y', DEFAULT_SHIELD_TEXT.titleFitPaddingY), min: 0, max: 80, step: 1, onChange: (value) => updateSystemProperty('title-fit-padding-y', value) })),
          Row('Size', RangedInput(h, { value: systemNumber('title-font-size', DEFAULT_SHIELD_TEXT.titleFontSize), min: 24, max: 120, step: 1, onChange: (value) => updateSystemProperty('title-font-size', value) })),
        ]),
          Sub('Menu Border/Title/Styling', 'Styling', false, [
          Row('Text Color', ColorInput(h, { value: menuThemingString('titleTextColor'), onChange: (value) => updateMenuThemingField('titleTextColor', value) })),
          Row('Text Opacity', RangedInput(h, { value: menuThemingNumber('titleTextOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('titleTextOpacity', value) })),
          Row('Glow Size', RangedInput(h, { value: menuThemingNumber('titleTextGlowSize'), min: 0, max: 40, step: 0.5, onChange: (value) => updateMenuThemingField('titleTextGlowSize', value) })),
          Row('Glow Alpha', RangedInput(h, { value: menuThemingNumber('titleTextGlowOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('titleTextGlowOpacity', value) })),
        ]),
          Sub('Menu Border/Title/Motion', 'Motion', false, [
          Row('Duration', RangedInput(h, { value: systemNumber('title-prism-ms', DEFAULT_MOTION.titlePrismMs), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('title-prism-ms', value) })),
          Row('Depth', RangedInput(h, { value: systemNumber('title-prism-depth', DEFAULT_MOTION.titlePrismDepth), min: 0, max: 220, step: 1, onChange: (value) => updateSystemProperty('title-prism-depth', value) })),
          Row('Back Lift', RangedInput(h, { value: systemNumber('title-prism-lift', DEFAULT_MOTION.titlePrismLift), min: 0, max: 160, step: 1, onChange: (value) => updateSystemProperty('title-prism-lift', value) })),
          Row('Perspective', RangedInput(h, { value: systemNumber('title-prism-perspective', DEFAULT_MOTION.titlePrismPerspective), min: 220, max: 1600, step: 10, onChange: (value) => updateSystemProperty('title-prism-perspective', value) })),
          Row('Face Angle', RangedInput(h, { value: systemNumber('title-prism-angle', DEFAULT_MOTION.titlePrismAngle), min: 60, max: 150, step: 1, onChange: (value) => updateSystemProperty('title-prism-angle', value) })),
        ]),
      ]),
        Sub('Menu Border/Caption Box', 'Caption Box', false, [
          Sub('Menu Border/Caption Box/Geometry', 'Geometry', true, [
          Row('Center Text', Checkbox(h, { checked: systemBoolean('caption-center-in-box', DEFAULT_SHIELD_TEXT.captionCenterInBox), onChange: (checked) => updateSystemProperty('caption-center-in-box', checked) })),
          Row('Text X', RangedInput(h, { value: systemNumber('caption-x', DEFAULT_SHIELD_TEXT.captionX), min: 0, max: 1440, step: 1, onChange: (value) => updateSystemProperty('caption-x', value) })),
          Row('Text Y', RangedInput(h, { value: systemNumber('caption-y', DEFAULT_SHIELD_TEXT.captionY), min: 0, max: 1080, step: 1, onChange: (value) => updateSystemProperty('caption-y', value) })),
          Row('Text Size', RangedInput(h, { value: systemNumber('caption-font-size', DEFAULT_SHIELD_TEXT.captionFontSize), min: 18, max: 90, step: 1, onChange: (value) => updateSystemProperty('caption-font-size', value) })),
          Row('Box X', RangedInput(h, { value: systemNumber('caption-box-x', DEFAULT_SHIELD_TEXT.captionBoxX), min: 0, max: 1440, step: 1, onChange: (value) => updateSystemProperty('caption-box-x', value) })),
          Row('Box Y', RangedInput(h, { value: systemNumber('caption-box-y', DEFAULT_SHIELD_TEXT.captionBoxY), min: 0, max: 1080, step: 1, onChange: (value) => updateSystemProperty('caption-box-y', value) })),
          Row('Box Width', RangedInput(h, { value: systemNumber('caption-box-width', DEFAULT_SHIELD_TEXT.captionBoxWidth), min: 200, max: 1200, step: 1, onChange: (value) => updateSystemProperty('caption-box-width', value) })),
          Row('Box Height', RangedInput(h, { value: systemNumber('caption-box-height', DEFAULT_SHIELD_TEXT.captionBoxHeight), min: 40, max: 180, step: 1, onChange: (value) => updateSystemProperty('caption-box-height', value) })),
        ]),
          Sub('Menu Border/Caption Box/Styling', 'Styling', false, [
          Row('Text Color', ColorInput(h, { value: menuThemingString('captionTextColor'), onChange: (value) => updateMenuThemingField('captionTextColor', value) })),
          Row('Show Boxes', Checkbox(h, { checked: systemBoolean('shield-text-debug', DEFAULT_SHIELD_TEXT.shieldTextDebug), onChange: (checked) => updateSystemProperty('shield-text-debug', checked) })),
        ]),
          Sub('Menu Border/Caption Box/Motion', 'Motion', false, [
          Row('Fade', RangedInput(h, { value: systemNumber('caption-transition-ms', DEFAULT_MOTION.captionFadeMs), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('caption-transition-ms', value) })),
        ]),
      ]),
        Sub('Menu Border/Back Button', 'Back Button', false, [
        Row('Back X', RangedInput(h, { value: systemNumber('back-button-x', DEFAULT_BACK_BUTTON.backButtonX), min: 0, max: 1440, step: 1, onChange: (value) => updateSystemProperty('back-button-x', value) })),
        Row('Back Y', RangedInput(h, { value: systemNumber('back-button-y', DEFAULT_BACK_BUTTON.backButtonY), min: 0, max: 1080, step: 1, onChange: (value) => updateSystemProperty('back-button-y', value) })),
      ]),
    ]),
      Section('Menu Item List', false, [
        Sub('Menu Item List/Stack', 'Stack', true, [
        Row('X Offset', RangedInput(h, { value: systemNumber('menu-x-offset', DEFAULT_STACK_TUNING.menuXOffset), min: -300, max: 300, step: 1, onChange: (value) => updateSystemProperty('menu-x-offset', value) })),
        Row('Y Offset', RangedInput(h, { value: systemNumber('menu-y-offset', DEFAULT_STACK_TUNING.menuYOffset), min: -300, max: 300, step: 1, onChange: (value) => updateSystemProperty('menu-y-offset', value) })),
        Row('Scale', RangedInput(h, { value: systemNumber('menu-scale', DEFAULT_STACK_TUNING.menuScale), min: 0.5, max: 1.5, step: 0.01, onChange: (value) => updateSystemProperty('menu-scale', value) })),
        Row('Width', RangedInput(h, { value: systemNumber('menu-width-scale', DEFAULT_STACK_TUNING.menuWidthScale), min: 0.6, max: 1.4, step: 0.01, onChange: (value) => updateSystemProperty('menu-width-scale', value) })),
        Row('Font', RangedInput(h, { value: systemNumber('menu-font-scale', DEFAULT_STACK_TUNING.menuFontScale), min: 0.6, max: 1.4, step: 0.01, onChange: (value) => updateSystemProperty('menu-font-scale', value) })),
      ]),
        Sub('Menu Item List/Layout Presets', 'Layout Presets', false, [
        ...layoutOptions.map((layoutId) =>
          Sub(`Menu Item List/Layout Presets/${layoutId}`, layoutLabel(config, layoutId), false, [
            Row('Start Y', RangedInput(h, { value: layoutNumber(layoutId, 'yStart', DEFAULT_LAYOUTS[layoutId]?.yStart ?? 274), min: 0, max: 1080, step: 1, onChange: (value) => updateLayoutField(layoutId, 'yStart', value) })),
            Row('Spacing', RangedInput(h, { value: layoutNumber(layoutId, 'spacing', DEFAULT_LAYOUTS[layoutId]?.spacing ?? 119), min: 0, max: 260, step: 1, onChange: (value) => updateLayoutField(layoutId, 'spacing', value) })),
            Row('Width', RangedInput(h, { value: layoutNumber(layoutId, 'rowWidth', DEFAULT_LAYOUTS[layoutId]?.rowWidth ?? 760), min: 240, max: 1200, step: 1, onChange: (value) => updateLayoutField(layoutId, 'rowWidth', value) })),
            ...Array.from({ length: layoutRowCount(layoutId) }, (_, index) =>
              Row(`Row ${index + 1} X`, RangedInput(h, { value: layoutRowX(layoutId, index), min: -400, max: 1440, step: 1, onChange: (value) => updateLayoutRowX(layoutId, index, value) })),
            ),
          ]),
        ),
      ]),
        Sub('Menu Item List/Rows', 'Rows', false, [
          Sub('Menu Item List/Rows/Styling', 'Styling', true, [
          Row('Hot Gold', ColorInput(h, { value: menuThemingString('rowHot'), onChange: (value) => updateMenuThemingField('rowHot', value) })),
          Row('Row Base', ColorInput(h, { value: menuThemingString('rowPanel'), onChange: (value) => updateMenuThemingField('rowPanel', value) })),
          Row('Row Text', ColorInput(h, { value: menuThemingString('rowText'), onChange: (value) => updateMenuThemingField('rowText', value) })),
          Row('Text Align', SelectInput(h, { value: menuThemingTextAlign, onChange: (value) => updateMenuThemingField('rowTextAlign', value), options: ROW_TEXT_ALIGN_OPTIONS })),
          Row('Selected', ColorInput(h, { value: menuThemingString('rowSelectedText'), onChange: (value) => updateMenuThemingField('rowSelectedText', value) })),
        ]),
          Sub('Menu Item List/Rows/Edge Falloff', 'Edge Falloff', false, [
          Row('Edge Alpha', RangedInput(h, { value: menuThemingNumber('rowEdgeOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('rowEdgeOpacity', value) })),
          Row('Edge Feather', RangedInput(h, { value: menuThemingNumber('rowEdgeFeather'), min: 0, max: 8, step: 0.1, onChange: (value) => updateMenuThemingField('rowEdgeFeather', value) })),
          Row('Glow Size', RangedInput(h, { value: menuThemingNumber('rowEdgeGlowSize'), min: 0, max: 48, step: 0.5, onChange: (value) => updateMenuThemingField('rowEdgeGlowSize', value) })),
          Row('Glow Alpha', RangedInput(h, { value: menuThemingNumber('rowEdgeGlowOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('rowEdgeGlowOpacity', value) })),
          Row('Selected Alpha', RangedInput(h, { value: menuThemingNumber('rowSelectedEdgeOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('rowSelectedEdgeOpacity', value) })),
          Row('Selected Feather', RangedInput(h, { value: menuThemingNumber('rowSelectedEdgeFeather'), min: 0, max: 8, step: 0.1, onChange: (value) => updateMenuThemingField('rowSelectedEdgeFeather', value) })),
          Row('Selected Glow', RangedInput(h, { value: menuThemingNumber('rowSelectedEdgeGlowSize'), min: 0, max: 64, step: 0.5, onChange: (value) => updateMenuThemingField('rowSelectedEdgeGlowSize', value) })),
          Row('Selected Glow Alpha', RangedInput(h, { value: menuThemingNumber('rowSelectedEdgeGlowOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('rowSelectedEdgeGlowOpacity', value) })),
        ]),
          Sub('Menu Item List/Rows/Motion', 'Motion', false, [
          Row('Target Fade', RangedInput(h, { value: systemNumber('selection-target-fade-ms', DEFAULT_MOTION.targetFadeMs), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('selection-target-fade-ms', value) })),
          Row('Row Color', RangedInput(h, { value: systemNumber( 'menu-item-color-transition-ms', systemNumber('selection-target-fade-ms', DEFAULT_MOTION.menuItemColorMs), ), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('menu-item-color-transition-ms', value) })),
          Row('Forward/Back', RangedInput(h, { value: systemNumber('transition-ms', DEFAULT_MOTION.transitionMs), min: 0, max: 2000, step: 10, onChange: (value) => updateSystemProperty('transition-ms', value) })),
          Row('Orbit Radius', RangedInput(h, { value: systemNumber('menu-orbit-radius', DEFAULT_MOTION.orbitRadius), min: 120, max: 1800, step: 5, onChange: (value) => updateSystemProperty('menu-orbit-radius', value) })),
          Row('Orbit Angle', RangedInput(h, { value: systemNumber('menu-orbit-angle', DEFAULT_MOTION.orbitAngle), min: 0, max: 180, step: 1, onChange: (value) => updateSystemProperty('menu-orbit-angle', value) })),
          Row('Easing', SelectInput(h, { value: systemString('menu-motion-easing', DEFAULT_MOTION.easing), onChange: (value) => updateSystemProperty('menu-motion-easing', value), options: MOTION_EASING_OPTIONS })),
          Row('Show Guide', Checkbox(h, { checked: systemBoolean('menu-orbit-debug', DEFAULT_MOTION.orbitDebug), onChange: (checked) => updateSystemProperty('menu-orbit-debug', checked) })),
          Row('Guide Center X', RangedInput(h, { value: systemNumber('menu-orbit-center-x', DEFAULT_MOTION.orbitCenterX), min: -1440, max: 2880, step: 1, onChange: (value) => updateSystemProperty('menu-orbit-center-x', value) })),
          Row('Guide Center Y', RangedInput(h, { value: systemNumber('menu-orbit-center-y', DEFAULT_MOTION.orbitCenterY), min: -1080, max: 2160, step: 1, onChange: (value) => updateSystemProperty('menu-orbit-center-y', value) })),
          Row('Guide Opacity', RangedInput(h, { value: systemNumber('menu-orbit-debug-opacity', DEFAULT_MOTION.orbitDebugOpacity), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('menu-orbit-debug-opacity', value) })),
        ]),
      ]),
        Sub('Menu Item List/Target Marker', 'Target Marker', false, [
          Sub('Menu Item List/Target Marker/Pulse Styling', 'Pulse Styling', true, [
          Row('Pulse', ColorInput(h, { value: menuThemingString('markerPulseColor'), onChange: (value) => updateMenuThemingField('markerPulseColor', value) })),
          Row('Radius', RangedInput(h, { value: menuThemingNumber('markerPulseRadius'), min: 0, max: 20, step: 0.1, onChange: (value) => updateMenuThemingField('markerPulseRadius', value) })),
          Row('Target', RangedInput(h, { value: menuThemingNumber('markerPulseTargetRadius'), min: 0, max: 20, step: 0.1, onChange: (value) => updateMenuThemingField('markerPulseTargetRadius', value) })),
          Row('Opacity', RangedInput(h, { value: menuThemingNumber('markerPulseOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('markerPulseOpacity', value) })),
          Row('Thickness', RangedInput(h, { value: menuThemingNumber('markerPulseThickness'), min: 0, max: 10, step: 0.1, onChange: (value) => updateMenuThemingField('markerPulseThickness', value) })),
          Row('Feather', RangedInput(h, { value: menuThemingNumber('markerPulseFeatherWidth'), min: 0, max: 20, step: 0.1, onChange: (value) => updateMenuThemingField('markerPulseFeatherWidth', value) })),
          Row('Edge Opacity', RangedInput(h, { value: menuThemingNumber('markerPulseEdgeOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('markerPulseEdgeOpacity', value) })),
        ]),
          Sub('Menu Item List/Target Marker/Ring Glow', 'Ring Glow', false, [
          Row('Ring Glow', RangedInput(h, { value: menuThemingNumber('markerRingGlowSize'), min: 0, max: 8, step: 0.1, onChange: (value) => updateMenuThemingField('markerRingGlowSize', value) })),
          Row('Ring Alpha', RangedInput(h, { value: menuThemingNumber('markerRingGlowOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('markerRingGlowOpacity', value) })),
        ]),
          Sub('Menu Item List/Target Marker/Inner Pulse', 'Inner Pulse', false, [
          Row('Inner Color', ColorInput(h, { value: menuThemingString('markerInnerPulseColor'), onChange: (value) => updateMenuThemingField('markerInnerPulseColor', value) })),
          Row('Inner Size', RangedInput(h, { value: menuThemingNumber('markerInnerPulseRadius'), min: 0, max: 120, step: 1, onChange: (value) => updateMenuThemingField('markerInnerPulseRadius', value) })),
          Row('Inner Alpha', RangedInput(h, { value: menuThemingNumber('markerInnerPulseOpacity'), min: 0, max: 1, step: 0.01, onChange: (value) => updateMenuThemingField('markerInnerPulseOpacity', value) })),
          Row('Inner Glow', RangedInput(h, { value: menuThemingNumber('markerInnerPulseGlowSize'), min: 0, max: 80, step: 1, onChange: (value) => updateMenuThemingField('markerInnerPulseGlowSize', value) })),
        ]),
          Sub('Menu Item List/Target Marker/Motion', 'Motion', false, [
          Row('Pulse Speed', RangedInput(h, { value: menuThemingNumber('markerContractSpeed'), min: 0, max: 12, step: 0.1, onChange: (value) => updateMenuThemingField('markerContractSpeed', value) })),
          Row('Inner Speed', RangedInput(h, { value: menuThemingNumber('markerInnerPulseSpeed'), min: 0, max: 12, step: 0.1, onChange: (value) => updateMenuThemingField('markerInnerPulseSpeed', value) })),
          Row('Single Cool', RangedInput(h, { value: menuThemingNumber('markerSingleCooldown'), min: 0, max: 10, step: 0.1, onChange: (value) => updateMenuThemingField('markerSingleCooldown', value) })),
          Row('Double Cool', RangedInput(h, { value: menuThemingNumber('markerDoubleCooldown'), min: 0, max: 10, step: 0.1, onChange: (value) => updateMenuThemingField('markerDoubleCooldown', value) })),
          Row('Double Gap', RangedInput(h, { value: menuThemingNumber('markerDoubleGap'), min: 0, max: 3, step: 0.01, onChange: (value) => updateMenuThemingField('markerDoubleGap', value) })),
        ]),
      ]),
        Sub('Menu Item List/Audio', 'Audio', false, [
        Row('Navigation', AudioAssetSelect(h, { value: systemString('ui-navigation-sound', DEFAULT_AUDIO.navigationSound), options: audioOptions, onChange: (value) => updateSystemProperty('ui-navigation-sound', value) })),
        Row('Level', RangedInput(h, { value: systemNumber('ui-navigation-volume', DEFAULT_AUDIO.navigationVolume), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('ui-navigation-volume', value) })),
        Row('Forward', AudioAssetSelect(h, { value: systemString('ui-forward-sound', DEFAULT_AUDIO.forwardSound), options: audioOptions, onChange: (value) => updateSystemProperty('ui-forward-sound', value) })),
        Row('Level', RangedInput(h, { value: systemNumber('ui-forward-volume', DEFAULT_AUDIO.forwardVolume), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('ui-forward-volume', value) })),
        Row('Back', AudioAssetSelect(h, { value: systemString('ui-back-sound', DEFAULT_AUDIO.backSound), options: audioOptions, onChange: (value) => updateSystemProperty('ui-back-sound', value) })),
        Row('Level', RangedInput(h, { value: systemNumber('ui-back-volume', DEFAULT_AUDIO.backVolume), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('ui-back-volume', value) })),
      ]),
    ]),
      Section('Sidebar', false, [
        Sub('Sidebar/Razor Numbers', 'Razor Numbers', true, [
        CheckLabel(h, { checked: systemBoolean('razor-digits-enabled', true), onChange: (checked) => updateSystemProperty('razor-digits-enabled', checked), text: 'Animated Numbers' }),
        CheckLabel(h, { checked: systemBoolean('razor-digits-escape', true), onChange: (checked) => updateSystemProperty('razor-digits-escape', checked), text: 'Digits fall beyond drip tips' }),
        Row('Speed', RangedInput(h, { value: systemNumber('razor-digits-speed', 1), min: 0.1, max: 5, step: 0.1, onChange: (value) => updateSystemProperty('razor-digits-speed', value) })),
      ]),
        Sub('Sidebar/Panel', 'Panel', true, [
        Row('Panel X', RangedInput(h, { value: systemNumber('side-x', DEFAULT_SIDE_PREVIEW.sideX), min: -300, max: 400, step: 1, onChange: (value) => updateSystemProperty('side-x', value) })),
        Row('Panel Y', RangedInput(h, { value: systemNumber('side-y', DEFAULT_SIDE_PREVIEW.sideY), min: -300, max: 400, step: 1, onChange: (value) => updateSystemProperty('side-y', value) })),
        Row('Scale', RangedInput(h, { value: systemNumber('side-scale', DEFAULT_SIDE_PREVIEW.sideScale), min: 0.5, max: 1.5, step: 0.01, onChange: (value) => updateSystemProperty('side-scale', value) })),
        Row('Perspective', RangedInput(h, { value: systemNumber('side-perspective', DEFAULT_SIDE_PREVIEW.sidePerspective), min: 500, max: 3000, step: 10, onChange: (value) => updateSystemProperty('side-perspective', value) })),
        Row('Opacity', RangedInput(h, { value: systemNumber('side-panel-opacity', DEFAULT_SIDE_PREVIEW.sidePanelOpacity), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('side-panel-opacity', value) })),
      ]),
        Sub('Sidebar/Rain', 'Rain', false, [
        Row('Density', RangedInput(h, { value: systemNumber('side-rain-density', DEFAULT_SIDE_PREVIEW.sideRainDensity), min: 0, max: 160, step: 1, onChange: (value) => updateSystemProperty('side-rain-density', value) })),
        Row('Speed', RangedInput(h, { value: systemNumber('side-rain-speed', DEFAULT_SIDE_PREVIEW.sideRainSpeed), min: 0.05, max: 5, step: 0.05, onChange: (value) => updateSystemProperty('side-rain-speed', value) })),
        Row('White Offset', RangedInput(h, { value: systemNumber('side-rain-color-offset', DEFAULT_SIDE_PREVIEW.sideRainColorOffset), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('side-rain-color-offset', value) })),
        Row('X Scale', RangedInput(h, { value: systemNumber('side-rain-x-scale', DEFAULT_SIDE_PREVIEW.sideRainXScale), min: 0.1, max: 8, step: 0.05, onChange: (value) => updateSystemProperty('side-rain-x-scale', value) })),
        Row('Y Scale', RangedInput(h, { value: systemNumber('side-rain-y-scale', DEFAULT_SIDE_PREVIEW.sideRainYScale), min: 0.1, max: 8, step: 0.05, onChange: (value) => updateSystemProperty('side-rain-y-scale', value) })),
      ]),
        Sub('Sidebar/Preview Text', 'Preview Text', false, [
        Row('Text Color', ColorInput(h, { value: menuThemingString('sideTextColor'), onChange: (value) => updateMenuThemingField('sideTextColor', value) })),
        Row('Text X', RangedInput(h, { value: systemNumber('side-content-x', DEFAULT_SIDE_PREVIEW.sideContentX), min: 0, max: 1440, step: 1, onChange: (value) => updateSystemProperty('side-content-x', value) })),
        Row('Text Y', RangedInput(h, { value: systemNumber('side-content-y', sideContentYFallback), min: 0, max: 1080, step: 1, onChange: (value) => updateSystemProperty('side-content-y', value) })),
        Row('Text Width', RangedInput(h, { value: systemNumber('side-content-width', DEFAULT_SIDE_PREVIEW.sideContentWidth), min: 80, max: 600, step: 1, onChange: (value) => updateSystemProperty('side-content-width', value) })),
        Row('Line Height', RangedInput(h, { value: systemNumber('side-line-height', sideLineHeightFallback), min: 24, max: 120, step: 1, onChange: (value) => updateSystemProperty('side-line-height', value) })),
        Row('Font', RangedInput(h, { value: systemNumber('side-font-scale', DEFAULT_SIDE_PREVIEW.sideFontScale), min: 0.6, max: 1.4, step: 0.01, onChange: (value) => updateSystemProperty('side-font-scale', value) })),
        Row('Text Opacity', RangedInput(h, { value: systemNumber('side-text-opacity', DEFAULT_SIDE_PREVIEW.sideTextOpacity), min: 0, max: 1, step: 0.01, onChange: (value) => updateSystemProperty('side-text-opacity', value) })),
          Sub('Sidebar/Preview Text/Text Animation', 'Text Animation', false, [
          Row('Sweep Start X', RangedInput(h, { value: systemNumber('side-flash-streak-offset', DEFAULT_SIDE_PREVIEW.sideFlashStreakOffset), min: -400, max: 400, step: 1, onChange: (value) => updateSystemProperty('side-flash-streak-offset', value) })),
          Row('Sweep Travel', RangedInput(h, { value: systemNumber('side-flash-streak-travel', DEFAULT_SIDE_PREVIEW.sideFlashStreakTravel), min: 0, max: 600, step: 1, onChange: (value) => updateSystemProperty('side-flash-streak-travel', value) })),
          Row('Left Bar X', RangedInput(h, { value: systemNumber('side-flash-spark-offset', DEFAULT_SIDE_PREVIEW.sideFlashSparkOffset), min: -400, max: 400, step: 1, onChange: (value) => updateSystemProperty('side-flash-spark-offset', value) })),
        ]),
      ]),
    ]),
      Section('Global Defaults', false, [
        Sub('Global Defaults/Named Themes', 'Named Themes', false, [
        Row('Theme', SelectInput(h, { value: activeThemeId, onChange: (value) => MainMenuConfigEditorMessage.PickedTheme({ themeId: value }), options: themeOptions.map((id) => ({ value: id, label: id })) })),
        h.div.class('mb-1.5 flex gap-1.5').children(SmallButton(h, { onClick: MainMenuConfigEditorMessage.ClickedAddTheme(), children: 'Add Theme' })),
          Sub('Global Defaults/Named Themes/Border Frame', 'Border Frame', false, [
          Row('Border', ColorInput(h, { value: activeTheme.border ?? '', onChange: (value) => updateThemeField('border', value) })),
          Row('Glow', ColorInput(h, { value: activeTheme.borderSoft ?? '', onChange: (value) => updateThemeField('borderSoft', value) })),
        ]),
          Sub('Global Defaults/Named Themes/Side Panel', 'Side Panel', false, [
          Row('Side Fill', ColorInput(h, { value: activeTheme.sidePanel ?? '', onChange: (value) => updateThemeField('sidePanel', value) })),
          Row('Side Edge', ColorInput(h, { value: activeTheme.sideEdge ?? '', onChange: (value) => updateThemeField('sideEdge', value) })),
        ]),
      ]),
    ]),
      Section('Menu Shell', false, [
        Sub('Menu Shell/Input', 'Input', true, [
        Row('Keyboard', Checkbox(h, { checked: systemBoolean('enable-keyboard', true), onChange: (checked) => updateSystemProperty('enable-keyboard', checked) })),
        Row('Gamepad', Checkbox(h, { checked: systemBoolean('enable-gamepad', true), onChange: (checked) => updateSystemProperty('enable-gamepad', checked) })),
        Row('Root Back', TextInput(h, { value: systemString('back-target', DEFAULT_AUDIO.backTarget), onChange: (value) => updateSystemProperty('back-target', value) })),
      ]),
    ]),
    )
  },
})

export const MainMenuConfigEditor = MainMenuConfigEditorNoDeps.pipe(Component.provide(GetMenuConfig.layer))
