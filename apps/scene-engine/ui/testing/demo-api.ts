/**
 * The /api answers of a small demo project, for the browser checks: one
 * title scene with a text that opens the menu scene, an image of a 2:1
 * badge, and an image whose long asset id is not in the registry.
 */
import type { Answer } from './browser-harness'

const project = {
  id: 'demo',
  name: 'Demo',
  entry: 'title',
  scenes: [
    { id: 'title', name: 'Title Screen' },
    { id: 'menu', name: 'Main Menu' },
  ],
  stage: { width: 1440, height: 1080 },
}

const scene = {
  id: 'title',
  name: 'Title Screen',
  stage: { width: 1440, height: 1080 },
  objects: [
    {
      id: 'headline',
      name: 'Headline',
      type: 'text',
      transform: { x: 'center', y: 70, width: 'auto', height: 'auto', anchor: 'center' },
      properties: { text: 'DEMO TITLE', 'font-size': 96, color: '#ffffff' },
      // In a preview, a click opens the menu scene.
      events: [{ trigger: 'click', action: 'navigate', target: 'menu' }],
      visible: true,
    },
    {
      id: 'badge',
      name: 'Badge',
      type: 'image',
      asset: 'badge',
      transform: { x: 10, y: 10, width: 30, height: 'auto' },
      appearance: { fit: 'contain' },
      visible: true,
    },
    {
      id: 'backdrop',
      name: 'Backdrop',
      type: 'image',
      asset: 'title-screen-background-artwork-final-version-two',
      transform: { x: 60, y: 60, width: 20, height: 20 },
      visible: true,
    },
  ],
}

const menu = {
  id: 'menu',
  name: 'Main Menu',
  stage: { width: 1440, height: 1080 },
  objects: [{ id: 'start', name: 'Start', type: 'text', transform: { x: 'center', y: 50, anchor: 'center' }, properties: { text: 'START GAME' }, visible: true }],
}

/** A 2:1 badge, so a layer that sizes itself from it has a known aspect ratio. */
const BADGE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#2a6da3"/></svg>'

export const demoApi: Readonly<Record<string, Answer>> = {
  '/api/projects/demo': { json: project },
  '/api/scenes/title?project=demo': { json: scene },
  '/api/scenes/menu?project=demo': { json: menu },
  '/api/projects/demo/registries/assets': { json: { badge: { type: 'image', file: '/assets/image/badge.svg' } } },
  '/api/projects/demo/registries/modules': { json: {} },
  '/api/projects/demo/registries/fonts': { json: {} },
  '/api/projects/demo/assets/image/badge.svg': { status: 200, contentType: 'image/svg+xml', body: BADGE_SVG },
  '/api/asset-library?type=image&usage=0&project=demo': { json: { assets: [{ id: 'badge', label: 'Badge', type: 'image', file: '/assets/image/badge.svg' }] } },
}
