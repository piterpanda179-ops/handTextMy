import { mathjax } from 'mathjax-full/js/mathjax.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { SVG } from 'mathjax-full/js/output/svg.js'
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js'

const adapter = liteAdaptor()
RegisterHTMLHandler(adapter)
const doc = mathjax.document('', {
  InputJax: new TeX({ packages: ['base', 'ams'] }),
  OutputJax: new SVG({ fontCache: 'none' }),
})
export function formula(tex: string, ink: string) {
  const out = adapter.outerHTML(doc.convert(tex, { display: true }))
  const svg = new DOMParser().parseFromString(out, 'text/html').querySelector('svg')!
  const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
  svg.setAttribute('width', String(w * 0.14))
  svg.setAttribute('height', String(h * 0.14))
  svg.setAttribute('color', ink)
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
}
