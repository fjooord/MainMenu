// TODO(port:F-STUB): a stub until lane B ports this page.
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

export const ProjectAssetsPage = Html.component({
  name: 'ProjectAssetsPage',
  props: Schema.Struct({ projectId: Schema.String, type: Schema.NullOr(Schema.String) }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: {},
  view: (h) => h.p.children('ProjectAssetsPage'),
})
