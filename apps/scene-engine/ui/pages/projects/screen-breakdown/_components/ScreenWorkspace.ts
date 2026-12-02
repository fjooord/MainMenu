/**
 * One screen's decomposition tree and its inspector: select a node, draft and
 * confirm a target/residual split, generate its images, mark a node final,
 * delete a split, and open any node's image. Each write refetches the
 * workspace before its success lands, so the tree and the buttons change in
 * one render, as the old page's local copy of the answer did.
 */
import { Command, Component, UiSchema, View } from '@effect/ui'
import { Html, HtmlSubscription } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import {
  type ExtractionNode,
  ExtractionNode as ExtractionNodeSchema,
  type ScreenWorkspaceData,
  SplitPromptDraft,
} from '@/features/asset-extraction/types'
import { GetScreenWorkspace } from '../../../../queries/GetScreenWorkspace'
import { ExtractionTag } from '../../../../queries/tags'
import { SceneApi, projectApi } from '../../../../shared/api'
import { failureOr } from '../../_components/failure'
import {
  buildGraphLayout,
  nodeImageUrl,
  promptForGeneratedNode,
  promptPanelsForNode,
  splitsByParent as groupSplits,
} from './graph-layout'

const ViewerImage = Schema.Struct({
  src: Schema.String,
  label: Schema.String,
  detail: Schema.String,
  promptLabel: Schema.optionalKey(Schema.String),
  prompt: Schema.optionalKey(Schema.String),
})
type ViewerImage = typeof ViewerImage.Type

export const ScreenWorkspaceMessage = UiSchema.TaggedEnum({
  ClickedNode: { nodeId: Schema.String },
  ClickedNodeImage: { image: ViewerImage },
  ClosedImage: {},
  PressedEscape: {},
  UpdatedInstruction: { value: Schema.String },
  UpdatedTargetPrompt: { value: Schema.String },
  UpdatedResidualPrompt: { value: Schema.String },
  /** The split form's submit, with the node it splits (null: none) and whether that node already has a split. */
  SubmittedSplit: { nodeId: Schema.NullOr(Schema.String), hasSplit: Schema.Boolean },
  ClickedDiscardDraft: {},
  ClickedSetFinal: { nodeId: Schema.String, final: Schema.Boolean },
  ClickedDeleteSplit: { nodeId: Schema.String },
  ConfirmedDeleteSplit: { nodeId: Schema.String },
  CancelledDeleteSplit: {},
  ClickedGenerateImages: { nodeId: Schema.String },
  SucceededDraftSplit: { draft: SplitPromptDraft },
  SucceededConfirmSplit: { selectNodeId: Schema.String },
  SucceededFinalizeNode: {},
  SucceededDeleteSplit: { nodeId: Schema.String },
  SucceededGenerateSplitImages: {},
  FailedWorkspaceAction: { message: Schema.String },
})

const Screen = { projectId: Schema.String, screenId: Schema.String }
const screensApi = (projectId: string, screenId: string, rest: string) =>
  projectApi(projectId, `/helpers/asset-extraction/screens/${screenId}${rest}`)
const nodeApi = (projectId: string, screenId: string, nodeId: string, rest: string) =>
  screensApi(projectId, screenId, `/nodes/${nodeId}${rest}`)

/** POST split-draft: the model's target and residual prompts for an instruction. */
export class DraftSplit extends Command.Service<DraftSplit>()('scene-engine/DraftSplit', {
  args: { ...Screen, nodeId: Schema.String, instruction: Schema.String },
  success: ScreenWorkspaceMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId, nodeId, instruction }) =>
        api.send(SplitPromptDraft, 'POST', nodeApi(projectId, screenId, nodeId, '/split-draft'), { instruction }).pipe(
          Effect.match({
            onSuccess: (draft) => ScreenWorkspaceMessage.SucceededDraftSplit({ draft }),
            onFailure: (error) => ScreenWorkspaceMessage.FailedWorkspaceAction({ message: failureOr(error, 'Prompt draft failed.') }),
          }),
        )
    }),
  )
}

const WorkspaceAnswer = Schema.Struct({ splits: Schema.Array(Schema.Struct({ targetNodeId: Schema.String })) })

/** POST splits: the confirmed split, whose target node is selected next. */
export class ConfirmSplit extends Command.Service<ConfirmSplit>()('scene-engine/ConfirmSplit', {
  args: { ...Screen, parentNodeId: Schema.String, instruction: Schema.String, targetPrompt: Schema.String, residualPrompt: Schema.String },
  success: ScreenWorkspaceMessage,
  invalidates: () => [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId, ...body }) =>
        api.send(WorkspaceAnswer, 'POST', screensApi(projectId, screenId, '/splits'), body).pipe(
          Effect.match({
            onSuccess: ({ splits }) =>
              ScreenWorkspaceMessage.SucceededConfirmSplit({ selectNodeId: splits[splits.length - 1]?.targetNodeId ?? body.parentNodeId }),
            onFailure: (error) => ScreenWorkspaceMessage.FailedWorkspaceAction({ message: failureOr(error, 'Split creation failed.') }),
          }),
        )
    }),
  )
}

/** POST finalize: marks a node final, or reopens it. */
export class FinalizeNode extends Command.Service<FinalizeNode>()('scene-engine/FinalizeNode', {
  args: { ...Screen, nodeId: Schema.String, final: Schema.Boolean },
  success: ScreenWorkspaceMessage,
  invalidates: () => [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId, nodeId, final }) =>
        api.send(ExtractionNodeSchema, 'POST', nodeApi(projectId, screenId, nodeId, '/finalize'), { final }).pipe(
          Effect.match({
            onSuccess: () => ScreenWorkspaceMessage.SucceededFinalizeNode(),
            onFailure: (error) => ScreenWorkspaceMessage.FailedWorkspaceAction({ message: failureOr(error, 'Node update failed.') }),
          }),
        )
    }),
  )
}

/** The old page asked before it deleted a split. */
export const ConfirmDeleteSplit = Command.make('scene-engine/ConfirmDeleteSplit', { args: { nodeId: Schema.String } }, ({ nodeId }) =>
  Effect.sync(() =>
    window.confirm('Delete this split and every descendant below its target/residual pair?')
      ? ScreenWorkspaceMessage.ConfirmedDeleteSplit({ nodeId })
      : ScreenWorkspaceMessage.CancelledDeleteSplit(),
  ),
)

/** DELETE split: the node's split and every node below it. */
export class DeleteSplit extends Command.Service<DeleteSplit>()('scene-engine/DeleteSplit', {
  args: { ...Screen, nodeId: Schema.String },
  success: ScreenWorkspaceMessage,
  invalidates: () => [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId, nodeId }) =>
        api.send(Schema.Unknown, 'DELETE', nodeApi(projectId, screenId, nodeId, '/split')).pipe(
          Effect.match({
            onSuccess: () => ScreenWorkspaceMessage.SucceededDeleteSplit({ nodeId }),
            onFailure: (error) => ScreenWorkspaceMessage.FailedWorkspaceAction({ message: failureOr(error, 'Split deletion failed.') }),
          }),
        )
    }),
  )
}

/** POST split/generate: runs the split's two image edits. */
export class GenerateSplitImages extends Command.Service<GenerateSplitImages>()('scene-engine/GenerateSplitImages', {
  args: { ...Screen, nodeId: Schema.String },
  success: ScreenWorkspaceMessage,
  invalidates: () => [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId, nodeId }) =>
        api.send(Schema.Unknown, 'POST', nodeApi(projectId, screenId, nodeId, '/split/generate')).pipe(
          Effect.match({
            onSuccess: () => ScreenWorkspaceMessage.SucceededGenerateSplitImages(),
            onFailure: (error) => ScreenWorkspaceMessage.FailedWorkspaceAction({ message: failureOr(error, 'Split image generation failed.') }),
          }),
        )
    }),
  )
}

/** A write's success waits for the workspace's refetch, so the new tree shows with it. */
const REFETCH_BUDGET = '30 seconds'

const ScreenWorkspaceModel = Schema.Struct({
  /** The selected node; null is the root. */
  selectedNodeId: Schema.NullOr(Schema.String),
  instruction: Schema.String,
  draft: Schema.NullOr(SplitPromptDraft),
  error: Schema.NullOr(Schema.String),
  pending: Schema.Boolean,
  viewer: Schema.NullOr(ViewerImage),
})

type Msg = typeof ScreenWorkspaceMessage.Type

const StatusPill = (h: Html.H<Msg>, node: ExtractionNode) => {
  switch (node.status) {
    case 'final':
      return h.span.class('pill green').children('final')
    case 'generated':
      return h.span.class('pill green').children('generated')
    case 'failed':
      return h.span.class('pill red').children('failed')
    case 'pending_model':
      return h.span.class('pill accent').children('pending image')
    case 'active':
      return h.span.class('pill').children('active')
  }
}

const NodeCard = (h: Html.H<Msg>, node: ExtractionNode, src: string, selected: boolean, image: ViewerImage) =>
  h.div.class(`node-card ${selected ? 'selected' : ''}`).children(
    h.button
      .class('node-image-trigger')
      .attr('type', 'button')
      .on('click', ScreenWorkspaceMessage.ClickedNodeImage({ image }))
      .attr('aria-label', `Open ${node.label} image`)
      .children(h.img.class('node-image').attr('src', src).attr('alt', node.label).attr('loading', 'lazy').attr('decoding', 'async')),
    h.button
      .class('node-body node-body-trigger')
      .attr('type', 'button')
      .on('click', ScreenWorkspaceMessage.ClickedNode({ nodeId: node.id }))
      .children(
        h.div.class('node-title-row').children(
          h.div.children(h.h3.class('node-title').children(node.label), h.p.class('node-detail').children(node.kind, ' · depth ', String(node.depth))),
          StatusPill(h, node),
        ),
        node.instruction ? h.p.class('node-detail').children(node.instruction) : null,
      ),
  )

const ImageViewerModal = (h: Html.H<Msg>, image: ViewerImage) =>
  h.div.class('image-modal').attr('role', 'dialog').attr('aria-modal', 'true').attr('aria-label', image.label).children(
    h.button.class('image-modal-backdrop').attr('type', 'button').attr('aria-label', 'Close image').on('click', ScreenWorkspaceMessage.ClosedImage()),
    h.div.class('image-modal-panel').children(
      h.div.class('image-modal-header').children(
        h.div.children(h.h2.class('surface-title').children(image.label), h.p.class('surface-note').children(image.detail)),
        h.button.class('button subtle').attr('type', 'button').on('click', ScreenWorkspaceMessage.ClosedImage()).children('Close'),
      ),
      h.div.class('image-modal-frame').children(h.img.attr('src', image.src).attr('alt', image.label).attr('decoding', 'async')),
      image.prompt
        ? h.div.class('image-modal-prompt').children(
            h.label.class('label').attr('for', 'image-modal-run-prompt').children(image.promptLabel ?? 'Run prompt'),
            h.textarea
              .attr('id', 'image-modal-run-prompt')
              .class('textarea prompt-textarea prompt-run-textarea')
              .value(image.prompt)
              .attr('readonly', ''),
          )
        : null,
    ),
  )

const view = (h: Html.H<Msg>, model: typeof ScreenWorkspaceModel.Type, data: ScreenWorkspaceData) => {
  const { draft, pending, instruction } = model
  const projectId = data.project.id
  const screenId = data.screen.id
  const nodesById = new Map(data.nodes.map((node) => [node.id, node]))
  const splitsByParent = groupSplits(data.splits)
  const splitsById = new Map(data.splits.map((split) => [split.id, split]))
  const selectedNodeId = model.selectedNodeId ?? data.screen.rootNodeId
  const selectedNode = nodesById.get(selectedNodeId) ?? nodesById.get(data.screen.rootNodeId)
  const graph = buildGraphLayout({ rootNodeId: data.screen.rootNodeId, nodesById, splitsByParent })
  const selectedNodeSplits = selectedNode ? splitsByParent.get(selectedNode.id) : undefined
  const selectedNodeSplit = selectedNodeSplits?.[0]
  const selectedNodeInputSplit = selectedNode?.splitId ? splitsById.get(selectedNode.splitId) : undefined
  const selectedNodeHasSplit = (selectedNodeSplits?.length ?? 0) > 0
  const selectedPromptPanels = selectedNode ? promptPanelsForNode(selectedNode, selectedNodeInputSplit, selectedNodeSplit) : []
  const draftInvalid = draft ? !draft.targetPrompt.trim() || !draft.residualPrompt.trim() : false

  const imageOf = (node: ExtractionNode): ViewerImage => {
    const prompt = node.splitId ? promptForGeneratedNode(node, splitsById.get(node.splitId)) : null
    return {
      src: nodeImageUrl(projectId, screenId, node.id, node.updatedAt),
      label: node.label,
      detail: `${node.kind} node · depth ${node.depth}`,
      ...(prompt ? { promptLabel: prompt.title, prompt: prompt.prompt } : {}),
    }
  }

  return h.div.class('workspace-grid').children(
    h.section.class('surface canvas-panel').children(
      h.div.class('surface-header').children(
        h.div.children(
          h.h2.class('surface-title').children('Decomposition Tree'),
          h.p
            .class('surface-note')
            .children(
              'Split any selected node into one target/residual pair. Confirmed splits run both image edits and attach the generated outputs to the tree.',
            ),
        ),
        h.span.class('pill').children(String(graph.nodes.length), ' nodes'),
      ),
      h.div.class('canvas-scroll').children(
        h.div.class('graph-canvas').attr('style', `width: ${graph.width}px; height: ${graph.height}px;`).children(
          h.svg
            .class('graph-edges')
            .attrs({ width: String(graph.width), height: String(graph.height), viewBox: `0 0 ${graph.width} ${graph.height}`, 'aria-hidden': 'true' })
            .children(
              graph.edges.map((edge) =>
                h.g.key(edge.id).children(
                  h.path.class(`graph-edge ${edge.kind}`).attrs({ d: edge.path }),
                  h.svgText
                    .class(`graph-edge-label ${edge.kind}`)
                    .attrs({ x: String(edge.labelX), y: String(edge.labelY), 'text-anchor': 'middle' })
                    .children(edge.kind),
                ),
              ),
            ),
          graph.nodes.length === 0
            ? h.div.class('empty').children(h.p.children('Missing root node.'))
            : graph.nodes.map((graphNode) =>
                h.div
                  .key(graphNode.node.id)
                  .class(`graph-node ${graphNode.node.id === selectedNodeId ? 'selected' : ''}`)
                  .attr('style', `transform: translate(${graphNode.x}px, ${graphNode.y}px);`)
                  .children(
                    NodeCard(
                      h,
                      graphNode.node,
                      nodeImageUrl(projectId, screenId, graphNode.node.id, graphNode.node.updatedAt),
                      graphNode.node.id === selectedNodeId,
                      imageOf(graphNode.node),
                    ),
                  ),
              ),
        ),
      ),
    ),
    h.aside.class('surface inspector').children(
      h.div.class('inspector-section').children(
        h.p.class('eyebrow').children(data.project.name),
        h.h2.class('page-title').children(data.screen.name),
        h.p.class('page-subtitle').children('Author the extraction tree with text-directed split operations.'),
      ),
      selectedNode
        ? h.div.class('inspector-section').children(
            h.div.class('node-title-row').children(
              h.div.children(
                h.h3.class('surface-title').children(selectedNode.label),
                h.p.class('surface-note').children(selectedNode.kind, ' node · depth ', String(selectedNode.depth)),
              ),
              StatusPill(h, selectedNode),
            ),
            h.div
              .class('selected-preview')
              .children(
                h.img
                  .attr('src', nodeImageUrl(projectId, screenId, selectedNode.id, selectedNode.updatedAt))
                  .attr('alt', selectedNode.label)
                  .attr('decoding', 'async'),
              ),
            selectedPromptPanels.length > 0
              ? h.div.class('prompt-history').children(
                  h.div.class('node-title-row').children(
                    h.div.children(
                      h.h3.class('surface-title').children('Run Prompts'),
                      h.p.class('surface-note').children('Prompts saved for the selected phase.'),
                    ),
                    h.span.class('pill').children(String(selectedPromptPanels.length), ' prompts'),
                  ),
                  selectedPromptPanels.map((panel) =>
                    h.div.key(panel.id).class('prompt-run').children(
                      h.div.class('prompt-run-heading').children(
                        h.label.class('label').attr('for', `run-prompt-${panel.id}`).children(panel.title),
                        h.span.class(`pill ${panel.kind === 'target' ? 'accent' : 'green'}`).children(panel.kind),
                      ),
                      h.p.class('help').children(panel.detail),
                      h.textarea
                        .attr('id', `run-prompt-${panel.id}`)
                        .class('textarea prompt-textarea prompt-run-textarea')
                        .value(panel.prompt)
                        .attr('readonly', ''),
                    ),
                  ),
                )
              : null,
          )
        : null,
      h.div.class('inspector-section').children(
        h.form
          .class('field')
          .on('submit', ScreenWorkspaceMessage.SubmittedSplit({ nodeId: selectedNode?.id ?? null, hasSplit: selectedNodeHasSplit }))
          .children(
            h.label.class('label').attr('for', 'split-instruction').children('Split instruction'),
            h.textarea
              .attr('id', 'split-instruction')
              .class('textarea')
              .value(instruction)
              .on('input', ({ value }) => ScreenWorkspaceMessage.UpdatedInstruction({ value }))
              .attr('placeholder', selectedNodeHasSplit ? 'select an unsplit child node to continue' : 'extract the yellow menu button group')
              .disabled(pending || selectedNodeHasSplit),
            selectedNodeHasSplit
              ? h.p.class('help').children('This node already has one target/residual pair. Continue from one of its child nodes.')
              : h.p.class('help').children('Draft the target and residual prompts first, then confirm when they look right.'),
            draft
              ? h.div.class('prompt-preview').children(
                  h.div.class('node-title-row').children(
                    h.div.children(
                      h.h3.class('surface-title').children('Prompt Draft'),
                      h.p.class('surface-note').children('Generated by ', draft.model),
                    ),
                    h.span.class('pill accent').children('review'),
                  ),
                  h.div.class('field').children(
                    h.label.class('label').attr('for', 'target-prompt').children('Target prompt'),
                    h.textarea
                      .attr('id', 'target-prompt')
                      .class('textarea prompt-textarea')
                      .value(draft.targetPrompt)
                      .disabled(pending)
                      .on('input', ({ value }) => ScreenWorkspaceMessage.UpdatedTargetPrompt({ value })),
                  ),
                  h.div.class('field').children(
                    h.label.class('label').attr('for', 'residual-prompt').children('Residual prompt'),
                    h.textarea
                      .attr('id', 'residual-prompt')
                      .class('textarea prompt-textarea')
                      .value(draft.residualPrompt)
                      .disabled(pending)
                      .on('input', ({ value }) => ScreenWorkspaceMessage.UpdatedResidualPrompt({ value })),
                  ),
                )
              : null,
            model.error ? h.p.class('error').children(model.error) : null,
            h.div.class('button-row').children(
              h.button
                .class('button primary')
                .attr('type', 'submit')
                .disabled(pending || selectedNodeHasSplit || !selectedNode || !instruction.trim() || draftInvalid)
                .children(pending ? 'Working...' : draft ? 'Confirm Split' : 'Draft Prompts'),
              draft
                ? h.button
                    .class('button subtle')
                    .attr('type', 'button')
                    .disabled(pending)
                    .on('click', ScreenWorkspaceMessage.ClickedDiscardDraft())
                    .children('Discard Draft')
                : null,
              selectedNode?.status === 'final'
                ? h.button
                    .class('button subtle')
                    .attr('type', 'button')
                    .disabled(pending)
                    .on('click', ScreenWorkspaceMessage.ClickedSetFinal({ nodeId: selectedNode.id, final: false }))
                    .children('Reopen Node')
                : h.button
                    .class('button subtle')
                    .attr('type', 'button')
                    .disabled(pending || !selectedNode)
                    .on('click', ScreenWorkspaceMessage.ClickedSetFinal({ nodeId: selectedNode?.id ?? '', final: true }))
                    .children('Mark Final'),
              selectedNodeHasSplit && selectedNode
                ? [
                    selectedNodeSplit?.status === 'pending_model' || selectedNodeSplit?.status === 'failed'
                      ? h.button
                          .key('generate')
                          .class('button primary')
                          .attr('type', 'button')
                          .disabled(pending)
                          .on('click', ScreenWorkspaceMessage.ClickedGenerateImages({ nodeId: selectedNode.id }))
                          .children('Generate Images')
                      : null,
                    h.button
                      .key('delete')
                      .class('button danger')
                      .attr('type', 'button')
                      .disabled(pending)
                      .on('click', ScreenWorkspaceMessage.ClickedDeleteSplit({ nodeId: selectedNode.id }))
                      .children('Delete Split'),
                  ]
                : null,
            ),
          ),
      ),
    ),
    model.viewer ? ImageViewerModal(h, model.viewer) : null,
  )
}

export const ScreenWorkspaceNoDeps = Html.component({
  name: 'ScreenWorkspace',
  props: Schema.Struct(Screen),
  model: ScreenWorkspaceModel,
  message: ScreenWorkspaceMessage,
  queries: { workspace: { query: GetScreenWorkspace, args: ({ props }) => ({ projectId: props.projectId, screenId: props.screenId }) } },
}).make({
  init: () => ({ selectedNodeId: null, instruction: '', draft: null, error: null, pending: false, viewer: null }),
  update: {
    ClickedNode: ($, { nodeId }) => $.evolve({ selectedNodeId: nodeId, draft: null, error: null }),
    ClickedNodeImage: ($, { image }) => $.evolve({ viewer: image }),
    ClosedImage: ($) => $.evolve({ viewer: null }),
    PressedEscape: ($) => $.evolve({ viewer: null }),
    UpdatedInstruction: ($, { value }) => $.evolve({ instruction: value, draft: null }),
    UpdatedTargetPrompt: ($, { value }) => ($.model.draft ? $.evolve({ draft: { ...$.model.draft, targetPrompt: value } }) : $.model),
    UpdatedResidualPrompt: ($, { value }) => ($.model.draft ? $.evolve({ draft: { ...$.model.draft, residualPrompt: value } }) : $.model),
    SubmittedSplit: ($, { nodeId, hasSplit }) => {
      const { projectId, screenId } = $.props
      const { draft } = $.model
      if (draft) {
        if (nodeId === null) return $.model
        return $.evolve({ pending: true, error: null }).run(
          ConfirmSplit.make({
            projectId,
            screenId,
            parentNodeId: nodeId,
            instruction: draft.instruction,
            targetPrompt: draft.targetPrompt,
            residualPrompt: draft.residualPrompt,
          }).pipe(Command.afterRefetch(REFETCH_BUDGET)),
        )
      }
      if (nodeId === null || !$.model.instruction.trim()) return $.model
      if (hasSplit) return $.evolve({ error: 'This image already has a split. Select its target or residual child to continue.' })
      return $.evolve({ pending: true, error: null }).run(DraftSplit.make({ projectId, screenId, nodeId, instruction: $.model.instruction }))
    },
    ClickedDiscardDraft: ($) => $.evolve({ draft: null }),
    ClickedSetFinal: ($, { nodeId, final }) =>
      nodeId === ''
        ? $.model
        : $.evolve({ pending: true, error: null }).run(
            FinalizeNode.make({ ...$.props, nodeId, final }).pipe(Command.afterRefetch(REFETCH_BUDGET)),
          ),
    ClickedDeleteSplit: ($, { nodeId }) => $.run(ConfirmDeleteSplit.make({ nodeId })),
    ConfirmedDeleteSplit: ($, { nodeId }) =>
      $.evolve({ pending: true, error: null }).run(DeleteSplit.make({ ...$.props, nodeId }).pipe(Command.afterRefetch(REFETCH_BUDGET))),
    CancelledDeleteSplit: ($) => $.model,
    ClickedGenerateImages: ($, { nodeId }) =>
      $.evolve({ pending: true, error: null }).run(GenerateSplitImages.make({ ...$.props, nodeId }).pipe(Command.afterRefetch(REFETCH_BUDGET))),
    SucceededDraftSplit: ($, { draft }) => $.evolve({ draft, pending: false }),
    SucceededConfirmSplit: ($, { selectNodeId }) =>
      $.evolve({ selectedNodeId: selectNodeId, instruction: '', draft: null, pending: false }),
    SucceededFinalizeNode: ($) => $.evolve({ pending: false }),
    SucceededDeleteSplit: ($, { nodeId }) => $.evolve({ selectedNodeId: nodeId, instruction: '', pending: false }),
    SucceededGenerateSplitImages: ($) => $.evolve({ pending: false }),
    FailedWorkspaceAction: ($, { message }) => $.evolve({ pending: false, error: message }),
  },
  subscriptions: ({ model }) => [
    model.viewer !== null &&
      HtmlSubscription.onDocument('keydown', ({ key }) => (key === 'Escape' ? ScreenWorkspaceMessage.PressedEscape() : undefined)),
  ],
  view: (h, model) =>
    AsyncResult.match(h.queries.workspace, {
      onInitial: () => View.text(''),
      onFailure: () => View.text(''),
      onSuccess: ({ value }) => view(h, model, value),
    }),
})

export const ScreenWorkspace = ScreenWorkspaceNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(GetScreenWorkspace.layer, DraftSplit.layer, ConfirmSplit.layer, FinalizeNode.layer, DeleteSplit.layer, GenerateSplitImages.layer).pipe(
      Layer.provide(SceneApi.layer),
    ),
  ),
)
