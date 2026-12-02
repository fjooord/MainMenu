/**
 * A text that truncates, and shows its full text in a hover tooltip only while
 * it overflows its box (the old OverflowTooltipText). The inspector has many
 * of these, so it is a view function with a mount, not a component: the mount
 * measures the text and adds or removes the tooltip node itself.
 */
import { Component, Mount } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Effect, Schema, Stream } from 'effect'

const TIP_CLASS =
  'pointer-events-none absolute left-0 top-full z-50 mt-1 hidden max-w-[260px] rounded-sm border border-[#3a3a3a] bg-[#111] px-2 py-1 text-[11px] leading-tight text-gray-200 shadow-lg group-hover:block group-focus-within:block'

/** Adds the tooltip after the text while the text overflows, and measures again on resize, hover and focus. */
export const ShowOverflowTip = Mount.make('ShowOverflowTip', { args: { text: Schema.String } }, (wrapper: HTMLElement, { text }, changes) =>
  Effect.gen(function* () {
    let current = text
    let tip: HTMLSpanElement | null = null
    const measure = () => {
      const node = wrapper.firstElementChild
      if (!(node instanceof HTMLElement)) return
      const overflowing = node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight
      if (overflowing) {
        tip ??= Object.assign(document.createElement('span'), { className: TIP_CLASS })
        tip.textContent = current
        if (tip.parentNode !== wrapper) wrapper.appendChild(tip)
      } else if (tip?.parentNode === wrapper) {
        wrapper.removeChild(tip)
      }
    }
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
        const node = wrapper.firstElementChild
        if (observer && node) observer.observe(node)
        wrapper.addEventListener('mouseenter', measure)
        wrapper.addEventListener('focusin', measure)
        return observer
      }),
      (observer) =>
        Effect.sync(() => {
          observer?.disconnect()
          wrapper.removeEventListener('mouseenter', measure)
          wrapper.removeEventListener('focusin', measure)
          tip?.remove()
        }),
    )
    yield* Stream.runForEach(changes, (args) =>
      Effect.sync(() => {
        current = args.text
        measure()
      }),
    )
    return Component.noop
  }),
)

/** The text in a truncating span, with the tooltip mount on its wrapper. */
export const OverflowText = <M>(h: Html.H<M>, options: { readonly text: string; readonly className: string; readonly wrapperClassName?: string }) =>
  h.span
    .class(`group relative block min-w-0 ${options.wrapperClassName ?? ''}`)
    .onMount(ShowOverflowTip({ text: options.text }))
    .children(h.span.class(options.className).children(options.text))
