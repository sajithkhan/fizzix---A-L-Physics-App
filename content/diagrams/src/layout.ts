/**
 * ADR-0038 · Where the redrawn past-paper pictures live and what they are called.
 *
 *   content/diagrams/<year>/<medium>/qNN/diagram.svg     the question's diagram
 *   content/diagrams/<year>/<medium>/qNN/option-N.svg    picture option N (1 to 5)
 *
 * In storage each picture gets the question's folder and a hash of the drawing:
 *   <question id>/diagram-r1a2b3c4d.png, <question id>/option-2-r1a2b3c4d.png
 * so the same drawing is never stored twice and a changed drawing never overwrites a picture
 * that an older question version points at.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export type Medium = 'ta' | 'si';
export const MEDIUMS: readonly Medium[] = ['ta', 'si'];

/** Part of every picture's hash: bump it when the renderer or fonts change the pictures. */
export const RENDER_VERSION = 'resvg-2x.v1';

export interface Picture {
  /** The SVG file in the repo. */
  file: string;
  svg: string;
  /** 8 hex digits of sha256(RENDER_VERSION + drawing). */
  hash: string;
}

export interface Redraw {
  year: number;
  medium: Medium;
  number: number;
  diagram: Picture | null;
  /** Five entries (null keeps that option as it is), or null when no option is redrawn. */
  options: Array<Picture | null> | null;
}

const YEAR = /^(19|20)[0-9]{2}$/;
const QUESTION = /^q([0-9]{2})$/;
const FILE = /^(diagram|option-([1-5]))\.svg$/;

export function pictureHash(svg: string): string {
  return createHash('sha256').update(`${RENDER_VERSION}\n${svg}`).digest('hex').slice(0, 8);
}

/** Checks a drawing is a plain, self-contained SVG: nothing it could load or run. */
export function checkSvg(svg: string): string | null {
  if (!/^<svg[\s>]/.test(svg.trimStart())) return 'not_svg';
  if (!/viewBox="0 0 [0-9.]+ [0-9.]+"/.test(svg)) return 'no_viewbox';
  if (/<script|<foreignObject|<image|\son[a-z]+=|href=|url\((?!#)/i.test(svg))
    return 'not_self_contained';
  if (svg.length > 200_000) return 'too_large';
  return null;
}

/** Reads every redrawing under root (content/diagrams). Throws on a misplaced file. */
export function readRedraws(root: string): Redraw[] {
  const out: Redraw[] = [];
  const dirs = (p: string) => readdirSync(p).filter((n) => statSync(join(p, n)).isDirectory());
  for (const year of dirs(root)
    .filter((n) => YEAR.test(n))
    .sort()) {
    for (const medium of dirs(join(root, year)).sort()) {
      if (!(MEDIUMS as readonly string[]).includes(medium)) {
        throw new Error(`unknown medium: ${year}/${medium}`);
      }
      for (const q of dirs(join(root, year, medium)).sort()) {
        const m = QUESTION.exec(q);
        const number = m ? Number(m[1]) : 0;
        if (!m || number < 1 || number > 60)
          throw new Error(`bad question folder: ${year}/${medium}/${q}`);
        const redraw: Redraw = {
          year: Number(year),
          medium: medium as Medium,
          number,
          diagram: null,
          options: null,
        };
        const folder = join(root, year, medium, q);
        for (const name of readdirSync(folder).sort()) {
          const f = FILE.exec(name);
          if (!f) throw new Error(`unexpected file: ${year}/${medium}/${q}/${name}`);
          const file = join(folder, name);
          const svg = readFileSync(file, 'utf8');
          const problem = checkSvg(svg);
          if (problem) throw new Error(`${problem}: ${year}/${medium}/${q}/${name}`);
          const picture = { file, svg, hash: pictureHash(svg) };
          if (f[2]) {
            redraw.options ??= [null, null, null, null, null];
            redraw.options[Number(f[2]) - 1] = picture;
          } else {
            redraw.diagram = picture;
          }
        }
        if (redraw.diagram || redraw.options) out.push(redraw);
      }
    }
  }
  return out;
}

export function diagramPath(questionId: string, p: Picture): string {
  return `${questionId}/diagram-r${p.hash}.png`;
}

export function optionPath(questionId: string, n: number, p: Picture): string {
  return `${questionId}/option-${n}-r${p.hash}.png`;
}
