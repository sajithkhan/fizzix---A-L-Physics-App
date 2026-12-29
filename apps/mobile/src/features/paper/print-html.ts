import { optionText, type ModelPaperPrint } from '@fizzix/shared';

export interface PrintLabels {
  /** "Model paper #2" */
  title: string;
  /** "Time: 24 min · 10 MCQs" */
  meta: string;
  /** "Choose the best answer for each question." */
  instructions: string;
  /** Unit names with their counts, in paper order: "அளவீடு (5)". */
  units: string[];
  /** "Answers are in the Fizzix app." */
  footer: string;
  /** Alt text for a picture. */
  pictureAlt: string;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text from the server goes into HTML as text, never as markup. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** Only https picture links (signed Storage URLs) are put in the page. */
function safeSrc(url: string | undefined): string | null {
  return url && /^https:\/\//.test(url) ? escapeHtml(url) : null;
}

/**
 * ST-34 · my paper as an A4 page in exam style: a header with the paper's number, time and
 * units, then numbered questions with options (1)–(5). Questions only: the print data has no
 * answers, and the answer key stays in the app. Content is in my medium (`lang`).
 */
export function paperPrintHtml(
  paper: ModelPaperPrint,
  labels: PrintLabels,
  pictures: Record<string, string>,
): string {
  const picture = (path: string | null, cls: string) => {
    if (!path) return '';
    const src = safeSrc(pictures[path]);
    return src ? `<img class="${cls}" src="${src}" alt="${escapeHtml(labels.pictureAlt)}" />` : '';
  };

  const questions = paper.items
    .map((item) => {
      const options = item.options
        .map((option, i) => {
          const text = optionText(option);
          const body =
            text !== null
              ? escapeHtml(text)
              : typeof option === 'string'
                ? ''
                : picture(option.image, 'option-picture');
          return `<li><span class="n">(${i + 1})</span> ${body}</li>`;
        })
        .join('');
      return `<section class="q"><p><b>${item.position}.</b> ${escapeHtml(item.stem)}</p>${picture(
        item.diagram_path,
        'diagram',
      )}<ol class="options">${options}</ol></section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${paper.medium}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(labels.title)}</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Noto Sans Tamil', 'Noto Sans Sinhala', 'Noto Sans', sans-serif; font-size: 11pt; line-height: 1.5; color: #000; margin: 0; }
  header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 6pt; margin-bottom: 8pt; }
  header h1 { font-size: 15pt; margin: 0; }
  header p { margin: 2pt 0 0; font-size: 10pt; }
  .units { font-size: 9.5pt; margin: 0 0 4pt; }
  .instructions { font-size: 10pt; font-style: italic; margin: 0 0 10pt; }
  .q { break-inside: avoid; page-break-inside: avoid; margin: 0 0 10pt; }
  .q p { margin: 0 0 3pt; }
  .options { list-style: none; margin: 0; padding: 0 0 0 14pt; }
  .options li { margin: 1pt 0; }
  .n { font-weight: bold; }
  .diagram { display: block; max-width: 70%; max-height: 60mm; margin: 4pt 0; }
  .option-picture { max-height: 25mm; vertical-align: middle; }
  footer { border-top: 1px solid #000; margin-top: 12pt; padding-top: 4pt; font-size: 9pt; text-align: center; }
</style>
</head>
<body>
<header lang="en"><h1>${escapeHtml(labels.title)}</h1><p>${escapeHtml(labels.meta)}</p></header>
<p class="units">${labels.units.map(escapeHtml).join(' · ')}</p>
<p class="instructions" lang="en">${escapeHtml(labels.instructions)}</p>
<main>${questions}</main>
<footer lang="en">${escapeHtml(labels.footer)}</footer>
</body>
</html>`;
}
