/**
 * ADR-0038 · Renders a redrawn SVG to the PNG the app shows (twice the drawing's size, white
 * background). Only the fonts kept in content/diagrams/fonts are used, so every machine
 * draws the same picture.
 */
import { Resvg } from '@resvg/resvg-js';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
/** The question-images bucket takes at most 2 MB a picture. */
export const MAX_PNG_BYTES = 2 * 1024 * 1024;

const fontFiles = readdirSync(FONT_DIR)
  .filter((n) => n.endsWith('.ttf'))
  .map((n) => join(FONT_DIR, n));

export function renderPng(svg: string): Uint8Array {
  const png = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: 2 },
    background: 'white',
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Liberation Serif' },
  })
    .render()
    .asPng();
  if (png.byteLength > MAX_PNG_BYTES) throw new Error('png_too_large');
  return new Uint8Array(png);
}
