/** The 404 view Next.js drew for an unknown URL or a missing project, scene or asset. */
import type { Html } from '@effect/ui/html'

export const NotFound = <M>(h: Html.H<M>) =>
  h.div
    .attr('style', 'font-family:system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;height:100vh;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center')
    .children(
      h.div.children(
        h.h1
          .attr('style', 'display:inline-block;margin:0 20px 0 0;padding:0 23px 0 0;font-size:24px;font-weight:500;vertical-align:top;line-height:49px;border-right:1px solid rgba(255,255,255,.3)')
          .children('404'),
        h.div.attr('style', 'display:inline-block').children(
          h.h2.attr('style', 'font-size:14px;font-weight:400;line-height:49px;margin:0').children('This page could not be found.'),
        ),
      ),
    )
