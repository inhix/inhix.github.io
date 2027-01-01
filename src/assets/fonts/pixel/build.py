"""Turns letters drawn as dots in a text file into a font. Needs fonttools and brotli.

python build.py like-tahoma-11-400.txt like-tahoma-11-400.woff2

The first lines of the text file give the font's name, size, height and license.
"""
import re
import sys

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

DOT = 100
source, target = sys.argv[1:]
text = open(source, encoding='utf-8').read()
info = dict(re.findall(r'^# (\w+): (.+)$', text, re.M))
size, ascent, descent, weight = (int(info[key]) for key in ('size', 'ascent', 'descent', 'weight'))


def outlines(dots):
    """Walks around the dots, so that a letter is one shape without seams."""
    edges = {}
    for x, y in dots:
        for start, end, beside in (
            ((x, y), (x, y + 1), (x - 1, y)),
            ((x, y + 1), (x + 1, y + 1), (x, y + 1)),
            ((x + 1, y + 1), (x + 1, y), (x + 1, y)),
            ((x + 1, y), (x, y), (x, y - 1)),
        ):
            if beside not in dots:
                edges.setdefault(start, []).append(end)
    while edges:
        first = point = next(iter(edges))
        direction, path = None, []
        while True:
            ends = edges[point]
            # Where two dots touch at a corner, turns right, to keep them apart.
            if direction and len(ends) > 1:
                right = (direction[1], -direction[0])
                ends.sort(key=lambda end: (end[0] - point[0], end[1] - point[1]) != right)
            end = ends.pop(0)
            if not ends:
                del edges[point]
            step = (end[0] - point[0], end[1] - point[1])
            if step != direction:
                path.append(point)
            direction, point = step, end
            if point == first:
                break
        last = path[-1]
        if len(path) > 3 and (path[0][0] - last[0], path[0][1] - last[1]) != (0, 0):
            second = path[1]
            if (last[0] == path[0][0] == second[0]) or (last[1] == path[0][1] == second[1]):
                path.pop(0)
        yield path


glyphs, widths, codes = {}, {}, {}
blank = TTGlyphPen(None)
glyphs['.notdef'], widths['.notdef'] = blank.glyph(), (6 * DOT, 0)
for block in re.split(r'\n\s*\n', text):
    head, *rows = block.strip().split('\n')
    if not head.startswith('U+'):
        continue
    code, width, left, top = head.split()
    name = f'uni{code[2:]}'
    dots = {
        (int(left) + x, int(top) - 1 - y) for y, row in enumerate(rows) for x, dot in enumerate(row) if dot == '#'
    }
    pen = TTGlyphPen(None)
    for path in outlines(dots):
        pen.moveTo((path[0][0] * DOT, path[0][1] * DOT))
        for x, y in path[1:]:
            pen.lineTo((x * DOT, y * DOT))
        pen.closePath()
    glyphs[name] = pen.glyph()
    widths[name] = (int(width) * DOT, min((x for x, _ in dots), default=0) * DOT)
    codes[int(code[2:], 16)] = name

style = 'Bold' if weight == 700 else 'Regular'
font = FontBuilder(size * DOT, isTTF=True)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(codes)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics(widths)
font.setupHorizontalHeader(ascent=ascent * DOT, descent=-descent * DOT)
font.setupNameTable(
    {
        'copyright': info['copyright'],
        'familyName': info['name'],
        'styleName': style,
        'licenseDescription': info['license'],
    }
)
font.setupOS2(
    sTypoAscender=ascent * DOT,
    sTypoDescender=-descent * DOT,
    usWinAscent=ascent * DOT,
    usWinDescent=descent * DOT,
    usWeightClass=weight,
)
font.setupPost()
font.font.flavor = 'woff2'
font.save(target)
