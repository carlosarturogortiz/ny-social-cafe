# Contornos de las palabras de fondo de los banners de la home (Bodoni Moda opsz 96 / 600, la fuente de los títulos)
# como trazados SVG: como texto (HTML, ::before o <text> SVG) una palabra de 30vw es candidata a LCP y le ganaba al
# fotograma 0; un <path> no. Uso (fontTools con soporte woff2):
#   uvx --from 'fonttools[woff]' python -I tools/media/banners-palabras.py \
#     ny-workcafe/assets/fonts/bodoni-moda-display-600.woff2 RITUAL LECHE ESPACIO HIELO > palabras.json
# Cada palabra: {w, h, d}; en index.html va como <svg class="banner__fondo" aria-hidden="true" viewBox="0 -160 w h+320" preserveAspectRatio="xMidYMid slice">
# <path d="d"/></svg> (y = 0 en la altura de mayúscula, línea base en y = h; espaciado -0,02 em: algo más apretado que los títulos, que usan -0,01 em).
import sys, json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[1])
gs = f.getGlyphSet(); cmap = f.getBestCmap(); hmtx = f['hmtx']
upm = f['head'].unitsPerEm
cap = f['OS/2'].sCapHeight
track = -0.02 * upm
out = {}
for w in sys.argv[2:]:
    pen = SVGPathPen(gs, ntos=lambda v: str(round(v)))
    x = 0
    for i, ch in enumerate(w):
        g = cmap[ord(ch)]
        # y hacia abajo, línea base en y = cap (el trazado va de 0 a cap)
        gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, cap)))
        x += hmtx[g][0] + (track if i < len(w) - 1 else 0)
    # recorte horizontal: de la primera tinta a la última (con el avance basta para centrar)
    out[w] = {'w': round(x), 'h': cap, 'd': pen.getCommands()}
print(json.dumps({'upm': upm, 'cap': cap, 'palabras': out}))
