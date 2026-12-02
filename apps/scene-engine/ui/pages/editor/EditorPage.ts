/**
 * The scene editor at /editor?project=…&scene=…: EditorProvider owns the
 * scene, and the layout reads it.
 */
import { Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { EditorLayout } from '../../editor/EditorLayout'
import { EditorProviderLayer, EditorProviderNoDeps } from '../../editor/EditorProvider'

const EditorPageProps = Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String })

/** The page without its Layers, for a test. */
export const EditorPageNoDeps = Html.component({
  name: 'EditorPage',
  props: EditorPageProps,
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    EditorProviderNoDeps(h, {
      props: { projectId: h.props.projectId, sceneId: h.props.sceneId },
      view: () => EditorLayout(h, { props: { projectId: h.props.projectId, sceneId: h.props.sceneId } }),
    }),
})

export const EditorPage = EditorPageNoDeps.pipe(Component.provide(EditorProviderLayer))
