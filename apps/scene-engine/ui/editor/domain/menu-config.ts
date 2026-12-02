/**
 * The main-menu-system component's menu config, as the inspector edits it:
 * the defaults, the config's shape, and the pure helpers that read and
 * normalize it (from the old MainMenuConfigEditor).
 */
export const DEFAULT_CONFIG_URL = '/modules/components/main-menu-system/menu-config.json'

export const DEFAULT_THEMES: Record<string, MenuTheme> = {
  blue: {
    border: '#3158e8',
    borderSoft: '#617bff',
    sidePanel: '#07515b',
    sideEdge: '#167783',
    sideText: '#dce0ee',
  },
  red: {
    border: '#c24334',
    borderSoft: '#e47b65',
    sidePanel: '#5a2d1f',
    sideEdge: '#b85a2c',
    sideText: '#ffe0d1',
  },
  yellow: {
    border: '#b4a64b',
    borderSoft: '#e2cf62',
    sidePanel: '#4a431c',
    sideEdge: '#c18c2f',
    sideText: '#fff1bc',
  },
  green: {
    border: '#45a86b',
    borderSoft: '#7ee29b',
    sidePanel: '#194f46',
    sideEdge: '#2db38d',
    sideText: '#d9fff2',
  },
  purple: {
    border: '#7c32c8',
    borderSoft: '#b06aff',
    sidePanel: '#2f3267',
    sideEdge: '#5b62c9',
    sideText: '#e3e7ff',
  },
}

export const DEFAULT_MENU_THEMING: MenuTheming = {
  rowHot: '#fbba2d',
  rowPanel: '#050505',
  rowSelectedText: '#050505',
  rowText: '#fbba2d',
  rowTextAlign: 'center',
  titleTextColor: '#ededed',
  titleTextOpacity: 1,
  titleTextGlowSize: 0,
  titleTextGlowOpacity: 0,
  captionTextColor: '#e4e7ff',
  sideTextColor: '#dce0ee',
  rowEdgeOpacity: 0.84,
  rowEdgeFeather: 0.7,
  rowEdgeGlowSize: 7,
  rowEdgeGlowOpacity: 0.45,
  rowSelectedEdgeOpacity: 0.96,
  rowSelectedEdgeFeather: 0.5,
  rowSelectedEdgeGlowSize: 12,
  rowSelectedEdgeGlowOpacity: 0.62,
  markerPulseColor: '#dce0cd',
  markerContractSpeed: 2,
  markerCooldown: 0,
  markerSingleCooldown: 1.4,
  markerDoubleCooldown: 1.4,
  markerDoubleGap: 0.15,
  markerPulseRadius: 2.7,
  markerPulseTargetRadius: 0,
  markerPulseOpacity: 0.15,
  markerPulseThickness: 1,
  markerPulseFeatherWidth: 4,
  markerPulseEdgeOpacity: 0.21,
  markerRingGlowSize: 0.7,
  markerRingGlowOpacity: 0.07,
  markerInnerPulseColor: '#fff38a',
  markerInnerPulseRadius: 30,
  markerInnerPulseOpacity: 0.8,
  markerInnerPulseGlowSize: 24,
  markerInnerPulseSpeed: 4.2,
}

export const STACK_LAYOUT_IDS = ['left-stack-5', 'left-stack-4', 'left-stack-3'] as const

export const DEFAULT_LAYOUTS: Record<string, MenuLayout> = {
  'left-stack-5': {
    label: 'Five Stack',
    itemCount: 5,
    yStart: 274,
    spacing: 119,
    rowX: [326, 210, 98, 154, 116],
    rowWidth: 760,
    itemProps: {
      'x-offset': -50,
      'y-offset': -10,
      'width-scale': 0.84,
      'font-scale': 0.96,
      'text-max-font-size': 64,
    },
  },
  'left-stack-4': {
    label: 'Four Stack',
    itemCount: 4,
    yStart: 276,
    spacing: 128,
    rowX: [320, 215, 100, 170],
    rowWidth: 760,
    itemProps: {
      'x-offset': -54,
      'y-offset': 10,
      'width-scale': 0.86,
      'text-max-font-size': 64,
    },
  },
  'left-stack-3': {
    label: 'Three Stack',
    itemCount: 3,
    yStart: 306,
    spacing: 184,
    rowX: [328, 120, 112],
    rowWidth: 760,
    itemProps: {
      'x-offset': -70,
      'y-offset': 38,
      'width-scale': 0.88,
      'font-scale': 0.94,
      'text-max-font-size': 60,
    },
  },
}

export const LAYOUT_OPTIONS = [
  { value: 'left-stack-5', label: 'Five Stack' },
  { value: 'left-stack-4', label: 'Four Stack' },
  { value: 'left-stack-3', label: 'Three Stack' },
]

export const PREVIEW_OPTIONS = [
  { value: 'rows', label: 'Rows' },
  { value: 'empty', label: 'Empty' },
  { value: 'image', label: 'Image' },
  { value: 'contribution-grid', label: 'Contribution Grid' },
  { value: 'controller', label: 'Controller' },
  { value: 'display-settings', label: 'Display' },
  { value: 'records-grid', label: 'Records' },
  { value: 'toggles', label: 'Toggle' },
]

export const DEFAULT_AUDIO = {
  navigationSound: 'ui-navigation',
  forwardSound: 'ui-forward',
  backSound: 'ui-back',
  navigationVolume: 1,
  forwardVolume: 1,
  backVolume: 1,
  backTarget: 'title',
}

export const DEFAULT_MOTION = {
  transitionMs: 300,
  themeTransitionMs: 220,
  targetFadeMs: 140,
  menuItemColorMs: 140,
  captionFadeMs: 220,
  orbitRadius: 360,
  orbitAngle: 18,
  orbitDebug: false,
  orbitCenterX: 720,
  orbitCenterY: 540,
  orbitDebugOpacity: 0.86,
  titlePrismMs: 340,
  titlePrismDepth: 66,
  titlePrismLift: 24,
  titlePrismPerspective: 620,
  titlePrismAngle: 120,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
}

export const DEFAULT_AUTHORING = {
  initialSelectedIndex: 1,
}

export const DEFAULT_STACK_TUNING = {
  menuXOffset: 0,
  menuYOffset: 0,
  menuScale: 1,
  menuWidthScale: 1,
  menuFontScale: 1,
}

export const DEFAULT_SHIELD_TEXT = {
  titleX: 179,
  titleY: 120,
  titleBoxWidth: 445,
  titleBoxHeight: 76,
  titleFitPaddingX: 16,
  titleFitPaddingY: 8,
  titleFontSize: 47,
  captionCenterInBox: true,
  captionX: 730,
  captionY: 950,
  captionFontSize: 56,
  captionBoxX: 344,
  captionBoxY: 902,
  captionBoxWidth: 762,
  captionBoxHeight: 85,
  shieldTextDebug: false,
}

export const DEFAULT_SIDE_PREVIEW = {
  sideX: 67,
  sideY: 0,
  sideScale: 1,
  sidePerspective: 1700,
  sidePanelOpacity: 0.53,
  sideRainDensity: 36,
  sideRainSpeed: 0.9,
  sideRainColorOffset: 0.36,
  sideRainXScale: 1,
  sideRainYScale: 1,
  sideContentX: 1027,
  sideContentY: 452,
  sideContentWidth: 250,
  sideLineHeight: 70,
  sideFontScale: 1,
  sideTextOpacity: 1,
  sideFlashStreakOffset: -10,
  sideFlashStreakTravel: 0,
  sideFlashSparkOffset: -34,
}

export const DEFAULT_BACK_BUTTON = {
  backButtonX: 150,
  backButtonY: 112,
}

export const MOTION_EASING_OPTIONS = [
  { value: 'cubic-bezier(0.16, 1, 0.3, 1)', label: 'Fluid' },
  { value: 'cubic-bezier(0.2, 0.8, 0.2, 1)', label: 'Soft' },
  { value: 'cubic-bezier(0.22, 1, 0.36, 1)', label: 'Snap' },
  { value: 'ease-in-out', label: 'Even' },
  { value: 'linear', label: 'Linear' },
]

export const ROW_TEXT_ALIGN_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
]

export const INPUT_CLASS = 'w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'
export const BUTTON_CLASS = 'bg-[#222] text-gray-300 border border-[#333] px-2 py-1 rounded-sm text-[11px] cursor-pointer hover:bg-[#2a2a2a] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed'

export type MenuTheme = Record<string, string | undefined>
export type MenuTheming = Record<string, string | number | undefined>
export type LayoutItemProps = Record<string, string | number | boolean | undefined>

export interface MenuLayout {
  label?: string | undefined
  itemCount?: number | undefined
  yStart?: number | undefined
  spacing?: number | undefined
  rowX?: number[] | undefined
  rowWidth?: number | undefined
  itemProps?: LayoutItemProps | undefined
}

export interface MenuPreview {
  type?: string | undefined
  rows?: string[] | undefined
  label?: string | undefined
  value?: string | undefined
  src?: string | undefined
  image?: string | undefined
  asset?: string | undefined
  layout?: PreviewLayout | undefined
  sidePanel?: MenuPreview | undefined
  detail?: MenuPreview | null | undefined
}

export interface PreviewLayout {
  x?: number | undefined
  y?: number | undefined
  width?: number | undefined
  height?: number | undefined
  scale?: number | undefined
  scaleX?: number | undefined
  scaleY?: number | undefined
  rotation?: number | undefined
  originX?: number | undefined
  originY?: number | undefined
  opacity?: number | undefined
  fit?: string | undefined
}

export interface MenuItem {
  id?: string | undefined
  label?: string | undefined
  description?: string | undefined
  caption?: string | undefined
  theme?: string | undefined
  enter?: string | undefined
  preview?: MenuPreview | undefined
}

export interface MenuNode {
  title?: string | undefined
  description?: string | undefined
  caption?: string | undefined
  theme?: string | undefined
  layout?: string | undefined
  preview?: MenuPreview | undefined
  items?: MenuItem[] | undefined
}

export interface MenuConfig {
  initial?: string | undefined
  layouts?: Record<string, MenuLayout> | undefined
  menuTheming?: MenuTheming | undefined
  themes?: Record<string, MenuTheme> | undefined
  menus?: Record<string, MenuNode> | undefined
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function asMenuConfig(value: unknown): MenuConfig | null {
  if (!isRecord(value) || !isRecord(value.menus)) return null
  return value as MenuConfig
}

export function cleanString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function cleanNumber(value: unknown, fallback: number): number {
  const next = Number(value)
  return Number.isFinite(next) ? next : fallback
}

export function cleanNumberArray(value: unknown, fallback: number[] = []): number[] {
  return Array.isArray(value)
    ? value.map((entry) => Number(entry)).filter((entry) => Number.isFinite(entry))
    : [...fallback]
}

export function cleanRowWidth(value: unknown, fallback = 760): number {
  if (Array.isArray(value)) {
    const widths = value.map((entry) => Number(entry)).filter((entry) => Number.isFinite(entry) && entry > 0)
    if (widths.length) return Math.max(...widths)
  }
  return cleanNumber(value, fallback)
}

export function normalizeId(value: string, fallback: string): string {
  const id = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return id || fallback
}

export function uniqueId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const root = normalizeId(base, 'menu')
  if (!used.has(root)) return root
  let index = 2
  while (used.has(`${root}-${index}`)) index += 1
  return `${root}-${index}`
}

export function normalizeItem(item: unknown, index: number): MenuItem {
  const source = isRecord(item) ? item : {}
  const label = cleanString(source.label, `Item ${index + 1}`)
  const preview = isRecord(source.preview) ? (source.preview as MenuPreview) : { type: 'rows', rows: [] }
  return {
    ...source,
    id: cleanString(source.id, normalizeId(label, `item-${index + 1}`)),
    label,
    description: cleanString(source.description),
    caption: cleanString(source.caption) || undefined,
    theme: cleanString(source.theme) || undefined,
    enter: cleanString(source.enter) || undefined,
    preview,
  }
}

export function normalizeMenu(menu: unknown, id: string): MenuNode {
  const source = isRecord(menu) ? menu : {}
  const items = Array.isArray(source.items) ? source.items.map(normalizeItem) : []
  return {
    ...source,
    title: cleanString(source.title, id === 'main' ? 'Main Menu' : id),
    theme: cleanString(source.theme, 'blue'),
    layout: cleanString(source.layout, 'left-stack-5'),
    description: cleanString(source.description) || undefined,
    caption: cleanString(source.caption) || undefined,
    items,
  }
}

export function normalizeLayout(layout: unknown, id: string): MenuLayout {
  const source = isRecord(layout) ? layout : {}
  const defaults = DEFAULT_LAYOUTS[id] ?? {}
  const itemProps = {
    ...(isRecord(defaults.itemProps) ? defaults.itemProps : {}),
    ...(isRecord(source.itemProps) ? source.itemProps : {}),
  } as LayoutItemProps
  const itemCountFallback = cleanNumber(defaults.itemCount, 5)
  const itemCount = Math.max(1, Math.min(5, Math.round(cleanNumber(source.itemCount, itemCountFallback))))
  const normalized: MenuLayout = {
    ...defaults,
    ...source,
    label: cleanString(source.label, defaults.label ?? id),
    itemProps,
  }
  if (source.itemCount !== undefined || defaults.itemCount !== undefined) normalized.itemCount = itemCount
  if (source.yStart !== undefined || defaults.yStart !== undefined) {
    normalized.yStart = cleanNumber(source.yStart, cleanNumber(defaults.yStart, 274))
  }
  if (source.spacing !== undefined || defaults.spacing !== undefined) {
    normalized.spacing = cleanNumber(source.spacing, cleanNumber(defaults.spacing, 119))
  }
  if (source.rowX !== undefined || defaults.rowX !== undefined) {
    normalized.rowX = cleanNumberArray(source.rowX, defaults.rowX).slice(0, itemCount)
  }
  if (source.rowWidth !== undefined || defaults.rowWidth !== undefined) {
    normalized.rowWidth = cleanRowWidth(source.rowWidth, cleanRowWidth(defaults.rowWidth, 760))
  }
  return normalized
}

export function normalizeLayouts(input: unknown): Record<string, MenuLayout> {
  const source = isRecord(input) ? input : {}
  const ids = new Set(STACK_LAYOUT_IDS)
  return Object.fromEntries(
    [...ids].map((id) => [id, normalizeLayout(source[id], id)]),
  ) as Record<string, MenuLayout>
}

export function normalizeConfig(input: MenuConfig | null): MenuConfig {
  const sourceMenus = isRecord(input?.menus) ? input?.menus ?? {} : {}
  const menus = Object.fromEntries(
    Object.entries(sourceMenus).map(([id, menu]) => [normalizeId(id, 'main'), normalizeMenu(menu, id)]),
  ) as Record<string, MenuNode>

  if (Object.keys(menus).length === 0) {
    menus.main = {
      title: 'Main Menu',
      theme: 'blue',
      layout: 'left-stack-5',
      items: [{ id: 'new-item', label: 'New Item', description: '', preview: { type: 'rows', rows: [] } }],
    }
  }

  const themes = {
    ...DEFAULT_THEMES,
    ...(isRecord(input?.themes) ? input?.themes : {}),
  } as Record<string, MenuTheme>
  const menuTheming = {
    ...DEFAULT_MENU_THEMING,
    ...(isRecord(input?.menuTheming) ? input?.menuTheming : {}),
  } as MenuTheming
  const layouts = normalizeLayouts(input?.layouts)

  const initial = cleanString(input?.initial)
  return {
    ...input,
    initial: initial && menus[initial] ? initial : Object.keys(menus)[0],
    layouts,
    menuTheming,
    themes,
    menus,
  }
}

export function cloneConfig(config: MenuConfig): MenuConfig {
  return structuredClone(config) as MenuConfig
}

export function menuIds(config: MenuConfig): string[] {
  return Object.keys(config.menus ?? {})
}

export function layoutIds(config: MenuConfig): string[] {
  const ordered = LAYOUT_OPTIONS.map((option) => option.value)
  return ordered
}

export function layoutLabel(config: MenuConfig, id: string): string {
  return config.layouts?.[id]?.label ?? DEFAULT_LAYOUTS[id]?.label ?? id
}

export function themeIds(config: MenuConfig): string[] {
  return Object.keys(config.themes ?? DEFAULT_THEMES)
}

export function itemName(item: MenuItem, index: number): string {
  return item.label || item.id || `Item ${index + 1}`
}

export function previewContent(preview: MenuPreview | undefined): MenuPreview {
  if (isRecord(preview?.detail)) return preview.detail as MenuPreview
  if (isRecord(preview?.sidePanel)) return preview.sidePanel as MenuPreview
  return preview ?? { type: 'rows', rows: [] }
}

export function previewRows(preview: MenuPreview | undefined): string[] {
  return Array.isArray(previewContent(preview).rows) ? previewContent(preview).rows! : []
}

export function previewImageSource(preview: MenuPreview | undefined): string {
  const content = previewContent(preview)
  return cleanString(content.src, cleanString(content.image, cleanString(content.asset)))
}

export function previewLayoutDefaults(preview: MenuPreview | undefined): { [K in Exclude<keyof PreviewLayout, 'fit'>]-?: number } & { fit: string } {
  const type = preview?.type ?? 'empty'
  if (type === 'image') {
    return { x: 990, y: 360, width: 278, height: 238, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, originX: 0.5, originY: 0.5, opacity: 0.92, fit: 'contain' }
  }
  if (['controller', 'display-settings', 'records-grid', 'contribution-grid', 'toggles'].includes(type)) {
    return { x: type === 'contribution-grid' ? 724 : 910, y: type === 'contribution-grid' ? 340 : 318, width: type === 'contribution-grid' ? 574 : 388, height: type === 'contribution-grid' ? 238 : 292, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, originX: type === 'contribution-grid' ? 0 : 0.74, originY: 0.5, opacity: 1, fit: 'contain' }
  }
  return { x: 1027, y: 452, width: 250, height: 210, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, originX: 0.5, originY: 0.5, opacity: 1, fit: 'contain' }
}

export function resolvedPreviewLayout(preview: MenuPreview | undefined) {
  const defaults = previewLayoutDefaults(preview)
  const layout = isRecord(preview?.layout) ? preview.layout as PreviewLayout : {}
  const uniformScale = cleanNumber(layout.scale, defaults.scale)
  return {
    x: cleanNumber(layout.x, defaults.x),
    y: cleanNumber(layout.y, defaults.y),
    width: cleanNumber(layout.width, defaults.width),
    height: cleanNumber(layout.height, defaults.height),
    scale: uniformScale,
    scaleX: cleanNumber(layout.scaleX, uniformScale),
    scaleY: cleanNumber(layout.scaleY, uniformScale),
    rotation: cleanNumber(layout.rotation, defaults.rotation),
    originX: cleanNumber(layout.originX, defaults.originX),
    originY: cleanNumber(layout.originY, defaults.originY),
    opacity: cleanNumber(layout.opacity, defaults.opacity),
    fit: cleanString(layout.fit, defaults.fit),
  }
}

export function rowsFromText(value: string): string[] {
  return value
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean)
}

export function optional(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed || undefined
}

export function hexForInput(value: string | undefined): string {
  const raw = String(value ?? '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`
  }
  return '#4e5f6c'
}
