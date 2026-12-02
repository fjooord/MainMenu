// TODO(port:F-STUB): the menu config editor is ported next.
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

export const MainMenuConfigEditor = Html.component({
  name: 'MainMenuConfigEditor',
  props: Schema.Struct({ path: Schema.String, properties: Schema.Record(Schema.String, Schema.Unknown) }),
  model: Schema.Null,
  message: Schema.Never,
}).make({ init: () => null, update: {}, view: (h) => h.div.children('MainMenuConfigEditor') })
