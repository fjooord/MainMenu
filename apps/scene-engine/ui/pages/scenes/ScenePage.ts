// TODO(port:F-STUB): a stub until lane A ports this page.
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

export const ScenePage = Html.component({
  name: 'ScenePage',
  props: Schema.Struct({ id: Schema.String, projectId: Schema.NullOr(Schema.String), returnTo: Schema.NullOr(Schema.String) }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: {},
  view: (h) => h.p.children('ScenePage'),
})
