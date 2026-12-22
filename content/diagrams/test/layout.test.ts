import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkSvg, diagramPath, optionPath, pictureHash, readRedraws } from '../src/layout.ts';
import { renderPng } from '../src/render.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10" height="10"></svg>';

function tree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'diagrams-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
}

describe('readRedraws', () => {
  it('reads diagrams and picture options per question', () => {
    const root = tree({
      '2026/ta/q03/diagram.svg': SVG,
      '2026/ta/q30/option-1.svg': SVG,
      '2026/ta/q30/option-4.svg': SVG,
      '2026/si/q03/diagram.svg': SVG,
      'fonts/x.txt': 'not a year',
    });
    const r = readRedraws(root);
    expect(r.map((x) => `${x.medium}${x.number}`)).toEqual(['si3', 'ta3', 'ta30']);
    expect(r[2]!.diagram).toBeNull();
    expect(r[2]!.options!.map((o) => o !== null)).toEqual([true, false, false, true, false]);
  });

  it('refuses misplaced files', () => {
    expect(() => readRedraws(tree({ '2026/en/q03/diagram.svg': SVG }))).toThrow('unknown medium');
    expect(() => readRedraws(tree({ '2026/ta/3/diagram.svg': SVG }))).toThrow(
      'bad question folder',
    );
    expect(() => readRedraws(tree({ '2026/ta/q61/diagram.svg': SVG }))).toThrow(
      'bad question folder',
    );
    expect(() => readRedraws(tree({ '2026/ta/q03/option-6.svg': SVG }))).toThrow('unexpected file');
    expect(() => readRedraws(tree({ '2026/ta/q03/diagram.png': 'x' }))).toThrow('unexpected file');
  });

  it('refuses drawings that load or run anything', () => {
    expect(checkSvg(SVG)).toBeNull();
    expect(checkSvg('<html></html>')).toBe('not_svg');
    expect(checkSvg(SVG.replace('</svg>', '<script>alert(1)</script></svg>'))).toBe(
      'not_self_contained',
    );
    expect(checkSvg(SVG.replace('</svg>', '<image href="https://x/y.png"/></svg>'))).toBe(
      'not_self_contained',
    );
    expect(checkSvg(SVG.replace('</svg>', '<rect onclick="x()"/></svg>'))).toBe(
      'not_self_contained',
    );
    expect(checkSvg(SVG.replace('</svg>', '<rect fill="url(#dots)"/></svg>'))).toBeNull();
  });
});

describe('picture names', () => {
  it('carry a hash of the drawing in the question folder', () => {
    const p = { file: 'x', svg: SVG, hash: pictureHash(SVG) };
    expect(p.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(pictureHash(SVG.replace('10', '11'))).not.toBe(p.hash);
    const id = '0b0e7a1c-1111-4222-8333-944455556666';
    expect(diagramPath(id, p)).toBe(`${id}/diagram-r${p.hash}.png`);
    expect(optionPath(id, 3, p)).toBe(`${id}/option-3-r${p.hash}.png`);
    // The database (question_versions.diagram_path) and the shared contract accept the name.
    expect(diagramPath(id, p)).toMatch(/^[0-9a-f-]{36}\/[a-z0-9-]{1,40}\.(png|jpg|webp)$/);
    expect(optionPath(id, 5, p)).toMatch(/^[0-9a-f-]{36}\/[a-z0-9-]{1,40}\.(png|jpg|webp)$/);
  });
});

describe('the committed drawings', () => {
  const redraws = readRedraws(ROOT);

  it('cover the same questions in both mediums', () => {
    const list = (m: string) =>
      redraws
        .filter((r) => r.medium === m)
        .map((r) => `${r.year}/${r.number}:${r.diagram ? 'd' : ''}${r.options ? 'o' : ''}`);
    expect(list('ta').length).toBeGreaterThan(20);
    expect(list('si')).toEqual(list('ta'));
  });

  it('redraw all five options whenever they redraw any', () => {
    for (const r of redraws.filter((x) => x.options)) {
      expect(
        r.options!.every((o) => o !== null),
        `${r.medium} Q${r.number}`,
      ).toBe(true);
    }
  });

  it('carry Tamil and Sinhala labels as outlines, not text', () => {
    // The renderer misplaces some Tamil and Sinhala vowel signs; tools/shape.py outlines them.
    for (const r of redraws) {
      for (const p of [r.diagram, ...(r.options ?? [])]) {
        if (p) expect(p.svg, p.file).not.toMatch(/<text[^>]*>[^<]*[\u0B80-\u0BFF\u0D80-\u0DFF]/);
      }
    }
  });

  it('render to PNG with the bundled fonts', () => {
    for (const r of redraws) {
      for (const p of [r.diagram, ...(r.options ?? [])]) {
        if (!p) continue;
        const png = renderPng(p.svg);
        expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
        expect(png.byteLength).toBeLessThan(400_000);
      }
    }
  }, 60_000);
});
