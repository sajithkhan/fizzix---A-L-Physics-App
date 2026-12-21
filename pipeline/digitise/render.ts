/**
 * AD-03 · PDF pages to PNG with poppler (pdfinfo, pdftoppm), installed on the runner.
 * Page images go to the model; crops are cut from the page at a higher resolution.
 */
import type { Box } from './schema.ts';

export interface Renderer {
  pageCount(pdf: string): Promise<number>;
  /** Page size in PDF points (1/72 inch). */
  pageSize(pdf: string, page: number): Promise<{ width: number; height: number }>;
  page(pdf: string, page: number, dpi: number): Promise<Uint8Array>;
  /** A rectangle of a page, in pixels at `dpi`. */
  crop(pdf: string, page: number, dpi: number, rect: Rect): Promise<Uint8Array>;
}

export type Rect = { x: number; y: number; w: number; h: number };

/** Extra space around a box the model gave, so labels at the edge are not cut off. */
export const PAD = 0.015;

/** A box (fractions of the page) to whole pixels at `dpi`, padded and kept on the page. */
export function boxToRect(box: Box, size: { width: number; height: number }, dpi: number): Rect {
  const pw = (size.width / 72) * dpi;
  const ph = (size.height / 72) * dpi;
  const x0 = Math.max(0, box.x0 - PAD) * pw;
  const y0 = Math.max(0, box.y0 - PAD) * ph;
  const x1 = Math.min(1, box.x1 + PAD) * pw;
  const y1 = Math.min(1, box.y1 + PAD) * ph;
  return {
    x: Math.floor(x0),
    y: Math.floor(y0),
    w: Math.max(1, Math.ceil(x1) - Math.floor(x0)),
    h: Math.max(1, Math.ceil(y1) - Math.floor(y0)),
  };
}

async function run(cmd: string, args: string[]): Promise<Uint8Array> {
  const out = await new Deno.Command(cmd, { args, stdout: 'piped', stderr: 'piped' }).output();
  if (!out.success) throw new Error(`${cmd}_failed`);
  return out.stdout;
}

export function popplerRenderer(tmpDir: string): Renderer {
  let n = 0;
  const png = async (args: string[]) => {
    const base = `${tmpDir}/r${++n}`;
    await run('pdftoppm', [...args, '-png', '-singlefile', base]);
    const bytes = await Deno.readFile(`${base}.png`);
    await Deno.remove(`${base}.png`);
    return bytes;
  };
  return {
    async pageCount(pdf) {
      const info = new TextDecoder().decode(await run('pdfinfo', [pdf]));
      const m = /^Pages:\s+(\d+)/m.exec(info);
      if (!m) throw new Error('pdfinfo_no_pages');
      return Number(m[1]);
    },
    async pageSize(pdf, page) {
      const info = new TextDecoder().decode(
        await run('pdfinfo', ['-f', `${page}`, '-l', `${page}`, pdf]),
      );
      const m = /Page\s+\d+\s+size:\s+([\d.]+)\s+x\s+([\d.]+)/.exec(info);
      if (!m) throw new Error('pdfinfo_no_size');
      return { width: Number(m[1]), height: Number(m[2]) };
    },
    page(pdf, page, dpi) {
      return png(['-f', `${page}`, '-l', `${page}`, '-r', `${dpi}`, pdf]);
    },
    crop(pdf, page, dpi, r) {
      return png([
        '-f',
        `${page}`,
        '-l',
        `${page}`,
        '-r',
        `${dpi}`,
        '-x',
        `${r.x}`,
        '-y',
        `${r.y}`,
        '-W',
        `${r.w}`,
        '-H',
        `${r.h}`,
        pdf,
      ]);
    },
  };
}
