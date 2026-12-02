import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { scene } from '../testing/editorFixture'
import { childPath, hitStack, insertLayer, mergeIntoLayer, moveLayer, removeLayer, resolveLayer, setLayerProperty } from './scene-ops'

const ids = (layers: ReadonlyArray<{ readonly id?: unknown }>) => layers.map((layer) => layer.id)

describe('scene-ops', () => {
  test('an edit returns a new scene and leaves the old one as it was', () => {
    const next = mergeIntoLayer(scene, '0', { transform: { x: 50 } })
    assert.deepStrictEqual(resolveLayer(next, '0')?.transform, { x: 50, y: 20, width: 'auto', height: 'auto' })
    assert.strictEqual(resolveLayer(scene, '0')?.transform && (resolveLayer(scene, '0')?.transform as { x: number }).x, 10)
    assert.strictEqual(mergeIntoLayer(scene, '9', { name: 'x' }), scene)
  })

  test('a dotted property write sets nested keys, and undefined removes the key', () => {
    const set = setLayerProperty(scene, '0', 'appearance.opacity', 0.5)
    assert.deepStrictEqual(resolveLayer(set, '0')?.appearance, { opacity: 0.5 })
    const cleared = setLayerProperty(set, '0', 'appearance.opacity', undefined)
    assert.deepStrictEqual(resolveLayer(cleared, '0')?.appearance, {})
  })

  test('insert and remove work at the top level and in a group', () => {
    const inserted = insertLayer(scene, '1', 1, { id: 'new' })
    assert.deepStrictEqual(ids(resolveLayer(inserted, '1')?.children as Array<{ id: string }>), ['leaf', 'new'])
    assert.strictEqual(childPath('1', 1), '1.children.1')
    assert.deepStrictEqual(ids(removeLayer(scene, '0').objects), ['group'])
  })

  test('a move within one list counts the removed layer, and a group never moves into itself', () => {
    assert.deepStrictEqual(ids(moveLayer(scene, '0', '2').objects), ['group', 'headline'])
    assert.deepStrictEqual(ids(moveLayer(scene, '0', '1.children.0').objects), ['group'])
    assert.strictEqual(moveLayer(scene, '1', '1.children.0'), scene)
  })

  test('the hit stack lists each ancestor, outermost first', () => {
    assert.deepStrictEqual(hitStack('1.children.0.children.2'), ['1', '1.children.0', '1.children.0.children.2'])
  })
})
