// TODO(port:F-STUB): a stub until lane A ports this page.
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

export const EditorPage = Html.component({
  name: 'EditorPage',
  props: Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: {},
  view: (h) => h.p.children('EditorPage'),
})
