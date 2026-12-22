"""Turns Tamil and Sinhala labels in the drawings into outlines (ADR-0038).

The renderer places some Tamil and Sinhala vowel signs wrongly (for example ெ in வெப்பநிலை,
ා in වාතය), so every label set in Noto Sans Tamil or Noto Sans Sinhala is shaped here with
HarfBuzz and written as a <path>, drawn with the same bundled fonts. Symbols and numbers stay
as text. Needs:  pip install -r tools/requirements.txt
Run on SVG files in place:  python3 -I tools/shape.py 2026/si/q44/diagram.svg ...
"""
import os, re, sys
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts')
FILES = {'Noto Sans Tamil': 'NotoSansTamil-Regular.ttf', 'Noto Sans Sinhala': 'NotoSansSinhala-Regular.ttf'}
_cache = {}

def _font(family):
    if family not in _cache:
        path = os.path.join(FONTS, FILES[family])
        face = hb.Face(hb.Blob.from_file_path(path))
        tt = TTFont(path)
        _cache[family] = (hb.Font(face), tt.getGlyphSet(), tt['head'].unitsPerEm)
    return _cache[family]

def outline(text, family, size, x, y, anchor='start'):
    """SVG path data for text set at (x, y) on its baseline."""
    font, glyphs, upem = _font(family)
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
    hb.shape(font, buf)
    k = size / upem
    width = sum(p.x_advance for p in buf.glyph_positions) * k
    pen_x = x - {'start': 0, 'middle': width / 2, 'end': width}[anchor]
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = font.glyph_to_string(info.codepoint)
        dx, dy = pen_x + pos.x_offset * k, y - pos.y_offset * k
        glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, dx, dy)))
        pen_x += pos.x_advance * k
    return pen.getCommands()

TEXT = re.compile(r'<text ([^>]*font-family="(Noto Sans (?:Tamil|Sinhala))"[^>]*)>([^<]*)</text>')

def _attr(attrs, name, default=None):
    m = re.search(rf'\b{name}="([^"]*)"', attrs)
    return m.group(1) if m else default

def outline_native(svg):
    """Replaces every plain Tamil or Sinhala <text> element with a filled <path>."""
    def repl(m):
        attrs, family, text = m.group(1), m.group(2), m.group(3)
        text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
        d = outline(text, family, float(_attr(attrs, 'font-size')), float(_attr(attrs, 'x')),
                    float(_attr(attrs, 'y')), _attr(attrs, 'text-anchor', 'start'))
        return f'<path d="{d}" fill="{_attr(attrs, "fill", "#111")}"><title>{m.group(3)}</title></path>'
    return TEXT.sub(repl, svg)

if __name__ == '__main__':
    for f in sys.argv[1:]:
        s = open(f).read(); t = outline_native(s)
        if t != s: open(f, 'w').write(t); print('shaped', f)
