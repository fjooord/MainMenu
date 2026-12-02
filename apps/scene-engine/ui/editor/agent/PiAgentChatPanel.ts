/**
 * The Scene Agent panel (the old PiAgentChatPanel and usePiAgentController):
 * chat with the desktop app's agent about the scene and the selected layer.
 * The agent's state is the bridge's: the panel shows the last state the bridge
 * sent, and keeps only the draft and the thinking level. In a plain browser
 * there is no bridge, and the panel shows Unavailable.
 */
import { Command, Component, Mount, Subscription, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema, Stream } from 'effect'
import { MAIN_MENU_AGENT_MODEL, MAIN_MENU_AGENT_THINKING_LEVELS } from '../../../desktop/types/main-menu'
import { AgentContext, AgentState, contextFromSelection, initialAgentState, isBusy, roleClass, roleLabel, statusText, ThinkingLevel, thinkingLevelOf } from '../domain/agent'
import { EditorProviderNoDeps } from '../EditorProvider'
import { DesktopBridge } from '../services/DesktopBridge'

export const PiAgentChatPanelProps = Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String })

export const PiAgentChatPanelModel = Schema.Struct({
  agent: AgentState,
  thinkingLevel: ThinkingLevel,
  draft: Schema.String,
  bridgeAvailable: Schema.Boolean,
})

export const PiAgentChatPanelMessage = UiSchema.TaggedEnum({
  SucceededGetAgentState: { state: AgentState },
  FailedGetAgentState: {},
  ReceivedAgentState: { state: AgentState },
  SucceededCallAgent: { state: AgentState },
  FailedCallAgent: {},
  UpdatedDraft: { draft: Schema.String },
  PressedEnterInDraft: {},
  ClickedSend: {},
  ClickedStop: {},
  ClickedClear: {},
  PickedThinkingLevel: { level: ThinkingLevel },
})

/** Reads the agent's state once. Fails when there is no bridge. */
export class GetAgentState extends Command.Service<GetAgentState>()('scene-engine/editor/GetAgentState', {
  success: PiAgentChatPanelMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const bridge = yield* DesktopBridge
      return () =>
        bridge.getState.pipe(
          Effect.match({
            onSuccess: (state) => PiAgentChatPanelMessage.SucceededGetAgentState({ state }),
            onFailure: () => PiAgentChatPanelMessage.FailedGetAgentState(),
          }),
        )
    }),
  )
}

/** Sends a message to the agent, with the editor's context. */
export class SendAgentMessage extends Command.Service<SendAgentMessage>()('scene-engine/editor/SendAgentMessage', {
  args: { message: Schema.String, context: AgentContext, thinkingLevel: ThinkingLevel },
  success: PiAgentChatPanelMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const bridge = yield* DesktopBridge
      return (request) =>
        bridge.sendMessage(request).pipe(
          Effect.match({
            onSuccess: (state) => PiAgentChatPanelMessage.SucceededCallAgent({ state }),
            onFailure: () => PiAgentChatPanelMessage.FailedCallAgent(),
          }),
        )
    }),
  )
}

/** Stops the agent's running turn. */
export class AbortAgent extends Command.Service<AbortAgent>()('scene-engine/editor/AbortAgent', { success: PiAgentChatPanelMessage }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const bridge = yield* DesktopBridge
      return () =>
        bridge.abort.pipe(
          Effect.match({
            onSuccess: (state) => PiAgentChatPanelMessage.SucceededCallAgent({ state }),
            onFailure: () => PiAgentChatPanelMessage.FailedCallAgent(),
          }),
        )
    }),
  )
}

/** Clears the agent's session and messages. */
export class ResetAgent extends Command.Service<ResetAgent>()('scene-engine/editor/ResetAgent', { success: PiAgentChatPanelMessage }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const bridge = yield* DesktopBridge
      return () =>
        bridge.reset.pipe(
          Effect.match({
            onSuccess: (state) => PiAgentChatPanelMessage.SucceededCallAgent({ state }),
            onFailure: () => PiAgentChatPanelMessage.FailedCallAgent(),
          }),
        )
    }),
  )
}

/** Keeps the message list scrolled to its end when a message or the status changes. */
export const ScrollToEnd = Mount.make(
  'ScrollToEnd',
  { args: { count: Schema.Number, status: Schema.String } },
  (node: HTMLElement, _args, changes) =>
    Stream.runForEach(changes, () =>
      Effect.sync(() => {
        node.scrollTop = node.scrollHeight
      }),
    ).pipe(Effect.as(Component.noop)),
)

type Model = typeof PiAgentChatPanelModel.Type

/** The bridge's state, with the thinking level read as a known one. */
const applied = (state: AgentState): Partial<Model> => {
  const thinkingLevel = thinkingLevelOf(state.thinkingLevel)
  return { agent: { ...state, thinkingLevel }, thinkingLevel, bridgeAvailable: true }
}

const PiAgentChatPanelDef = Html.component({
  name: 'PiAgentChatPanel',
  props: PiAgentChatPanelProps,
  model: PiAgentChatPanelModel,
  message: PiAgentChatPanelMessage,
  reads: { provider: EditorProviderNoDeps },
})

const send = PiAgentChatPanelDef.update(($) => {
  const message = $.model.draft.trim()
  if (!message || !$.model.bridgeAvailable) return $.model
  const { scene, selectedPath } = $.reads.provider
  const context = contextFromSelection({ projectId: $.props.projectId, sceneId: $.props.sceneId, scene, selectedPath })
  return $.evolve({ draft: '' }).run(SendAgentMessage.make({ message, context, thinkingLevel: $.model.thinkingLevel }))
})

const BUTTON_CLASS =
  'h-7 border border-[#3a3a3a] bg-[#202020] px-2 text-[11px] text-gray-300 hover:bg-[#292929] active:translate-y-px disabled:cursor-not-allowed disabled:text-gray-600'

export const PiAgentChatPanelNoDeps = PiAgentChatPanelDef.make({
  init: ($) => $.set({ agent: initialAgentState, thinkingLevel: thinkingLevelOf(initialAgentState.thinkingLevel), draft: '', bridgeAvailable: true }).run(GetAgentState.make()),
  update: {
    SucceededGetAgentState: ($, { state }) => $.evolve(applied(state)),
    FailedGetAgentState: ($) => $.evolve({ bridgeAvailable: false }),
    ReceivedAgentState: ($, { state }) => $.evolve(applied(state)),
    SucceededCallAgent: ($, { state }) => $.evolve(applied(state)),
    FailedCallAgent: ($) => $.model,
    UpdatedDraft: ($, { draft }) => $.evolve({ draft }),
    PressedEnterInDraft: send,
    ClickedSend: send,
    ClickedStop: ($) => $.run(AbortAgent.make()),
    ClickedClear: ($) => $.run(ResetAgent.make()),
    PickedThinkingLevel: ($, { level }) => $.evolve({ thinkingLevel: level }),
  },
  view: (h, model) => {
    const { agent, bridgeAvailable } = model
    const busy = isBusy(agent)
    const { scene, selectedPath } = h.reads.provider
    const context = contextFromSelection({ projectId: h.props.projectId, sceneId: h.props.sceneId, scene, selectedPath })
    return h.aside.class('flex min-h-0 flex-1 flex-col overflow-hidden border border-[#262626] bg-[#181818] p-2 pb-3 font-mono text-[11px]').children(
      h.div.class('mb-2 flex items-center justify-between gap-2').children(
        h.div.class('min-w-0').children(
          h.h3.class('m-0 text-[12px] font-bold uppercase tracking-wide text-gray-100').children('Scene Agent'),
          h.div.class('mt-0.5 truncate text-[10px] text-gray-600').children(context.selectedName ?? scene?.name ?? h.props.sceneId),
        ),
        h.div.class('flex shrink-0 items-center gap-1.5').children(
          h.span.class(
            `h-2 w-2 rounded-full border ${
              busy
                ? 'border-[#c7a14a] bg-[#c7a14a]'
                : agent.status === 'error'
                  ? 'border-[#c06b6b] bg-[#c06b6b]'
                  : bridgeAvailable
                    ? 'border-[#5d7d67] bg-[#5d7d67]'
                    : 'border-[#555]'
            }`,
          ),
          h.span.class('max-w-[96px] truncate text-[10px] uppercase tracking-wide text-gray-500').children(statusText(agent, bridgeAvailable)),
        ),
      ),
      h.div.class('mb-2 grid grid-cols-[minmax(0,1fr)_104px] gap-1.5').children(
        h.div
          .attr('title', MAIN_MENU_AGENT_MODEL.id)
          .class('flex h-6 min-w-0 items-center border border-[#303030] bg-[#141414] px-2 text-[10px] text-gray-500')
          .children(h.span.class('truncate').children(MAIN_MENU_AGENT_MODEL.label)),
        h.select
          .attr('aria-label', 'Thinking level')
          .value(model.thinkingLevel)
          .on('change', ({ value }) => PiAgentChatPanelMessage.PickedThinkingLevel({ level: thinkingLevelOf(value) }))
          .disabled(!bridgeAvailable || busy)
          .class(
            'h-6 border border-[#333] bg-[#111] px-1 text-[10px] text-gray-300 outline-none focus:border-[#5d7790] disabled:cursor-not-allowed disabled:opacity-55',
          )
          .children(MAIN_MENU_AGENT_THINKING_LEVELS.map((option) => h.option.key(option.id).attr('value', option.id).children(option.label))),
      ),
      h.div
        .class('min-h-0 flex-1 overflow-auto border-y border-[#242424] py-2 pr-1')
        .onMount(ScrollToEnd({ count: agent.messages.length, status: agent.status }))
        .children(
          agent.messages.length === 0
            ? h.div.class('grid h-full place-items-center text-[11px] text-gray-600').children('No messages')
            : h.div.class('space-y-2').children(
                agent.messages.map((message) =>
                  h.div.key(message.id).class(`rounded-sm border px-2 py-1.5 ${roleClass(message.role)}`).children(
                    h.div.class('mb-1 text-[9px] font-bold uppercase tracking-wide text-gray-500').children(roleLabel(message.role)),
                    h.div.class('whitespace-pre-wrap break-words leading-snug').children(message.text || '...'),
                  ),
                ),
              ),
        ),
      h.div.class('mt-2 space-y-2').children(
        h.textarea
          .value(model.draft)
          .on('input', ({ value }) => PiAgentChatPanelMessage.UpdatedDraft({ draft: value }))
          .on('keydown', ({ key, shift }) => (key === 'Enter' && !shift ? PiAgentChatPanelMessage.PressedEnterInDraft() : undefined), { preventDefault: true })
          .disabled(!bridgeAvailable)
          .attr('placeholder', 'Message Scene Agent')
          .class(
            'h-[54px] w-full resize-none border border-[#333] bg-[#111] px-2 py-1.5 text-[11px] leading-snug text-gray-100 outline-none placeholder:text-gray-700 focus:border-[#5d7790] disabled:cursor-not-allowed disabled:opacity-55',
          ),
        h.div.class('grid grid-cols-[1fr_auto_auto] gap-1.5').children(
          h.button
            .attr('type', 'button')
            .on('click', PiAgentChatPanelMessage.ClickedSend())
            .disabled(!bridgeAvailable || model.draft.trim().length === 0)
            .class(
              'h-7 border border-[#405064] bg-[#26313d] px-2 text-[11px] font-bold text-gray-100 hover:bg-[#303d4b] active:translate-y-px disabled:cursor-not-allowed disabled:border-[#2f2f2f] disabled:bg-[#1b1b1b] disabled:text-gray-600',
            )
            .children('Send'),
          h.button.attr('type', 'button').on('click', PiAgentChatPanelMessage.ClickedStop()).disabled(!busy).class(BUTTON_CLASS).children('Stop'),
          h.button
            .attr('type', 'button')
            .on('click', PiAgentChatPanelMessage.ClickedClear())
            .disabled(agent.messages.length === 0 && !agent.sessionId)
            .class(BUTTON_CLASS)
            .children('Clear'),
        ),
      ),
    )
  },
  subscriptions: () => [
    Subscription.make(
      'agent-states',
      Stream.unwrap(Effect.map(Effect.service(DesktopBridge), (bridge) => bridge.agentStates.pipe(Stream.map((state) => PiAgentChatPanelMessage.ReceivedAgentState({ state }))))),
    ),
  ],
})

export const PiAgentChatPanel = PiAgentChatPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetAgentState.layer, SendAgentMessage.layer, AbortAgent.layer, ResetAgent.layer).pipe(Layer.provideMerge(DesktopBridge.layer)),
  ),
)
