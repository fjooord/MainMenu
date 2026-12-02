/** The editor's top bar: the app, the project link, the scene name, and the saved state (the old EditorTopBar). */
import type { Html } from '@effect/ui/html'

/** `my-demo` reads `My Demo`. */
const displayProject = (projectId: string | null) =>
  projectId
    ? projectId
        .split('-')
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')
    : 'Project'

export const EditorTopBar = <M>(
  h: Html.H<M>,
  options: { readonly projectId: string | null; readonly sceneId: string; readonly sceneName: string; readonly dirty: boolean },
) => {
  const { projectId, sceneName, dirty } = options
  return h.header
    .key('topbar')
    .class('flex min-w-0 items-center justify-between gap-3 border-b border-[#2c2c2c] bg-[#171717] px-3 font-mono text-[11px]')
    .attr('style', 'grid-area: topbar;')
    .children(
      h.div.class('flex min-w-0 items-center gap-2').children(
        h.span.class('shrink-0 text-[12px] font-bold uppercase tracking-wide text-gray-100').children('Main Menu'),
        h.span.class('text-gray-700').children('/'),
        h.a
          .attr('href', projectId ? `/projects/${encodeURIComponent(projectId)}` : '/')
          .class('shrink-0 rounded-sm px-1 py-0.5 text-gray-400 no-underline hover:bg-[#232323] hover:text-gray-100 active:translate-y-px')
          .children(displayProject(projectId)),
        h.span.class('text-gray-700').children('/'),
        h.span.class('min-w-0 truncate text-gray-300').children(sceneName),
      ),
      h.div.class('flex shrink-0 items-center gap-2').children(
        h.span.class(
          `h-2 w-2 rounded-full border ${
            dirty ? 'border-[#d6b744] bg-[#d6b744] shadow-[0_0_0_2px_rgba(214,183,68,0.14)]' : 'border-[#4c5c50] bg-transparent'
          }`,
        ),
        h.span.class(`uppercase tracking-wide ${dirty ? 'text-[#d6c783]' : 'text-gray-600'}`).children(dirty ? 'Unsaved changes' : 'Saved'),
      ),
    )
}
