import type { ModelPaperPrint } from '@fizzix/shared';
import { escapeHtml, paperPrintHtml, type PrintLabels } from '@/features/paper/print-html';

// ST-34 · the A4 exam-style page: questions only, in my medium, nothing from the server as markup.

const Q = '6f3b23c3-b190-5bfa-9f5a-3cb577516bfe';
const paper: ModelPaperPrint = {
  number: 2,
  total: 2,
  minutes: 5,
  medium: 'ta',
  units: [{ unit_id: Q, count: 2 }],
  items: [
    {
      position: 1,
      stem: 'ஒரு பந்து <script>alert(1)</script> எறியப்படுகிறது',
      options: ['10 m', '20 m', '30 m', '40 m', '50 m'],
      diagram_path: `${Q}/diagram.png`,
    },
    {
      position: 2,
      stem: 'வரைபடம் எது?',
      options: ['A', { image: `${Q}/option-2.png` }, 'C', 'D', 'E'],
      diagram_path: null,
    },
  ],
};
const labels: PrintLabels = {
  title: 'Model paper #2',
  meta: 'Time: 5 min · 2 MCQs',
  instructions: 'Choose the best answer for each question.',
  units: ['அளவீடு (2)'],
  footer: 'Answers and explanations are in the Fizzix app.',
  pictureAlt: 'Picture',
};
const pictures = {
  [`${Q}/diagram.png`]: 'https://example.supabase.co/storage/v1/object/sign/q/diagram.png?token=t',
  [`${Q}/option-2.png`]: 'javascript:alert(1)',
};

describe('ST-34 print page', () => {
  const html = paperPrintHtml(paper, labels, pictures);

  it('is an A4 page in the paper medium with the header and units', () => {
    expect(html).toContain('size: A4');
    expect(html).toContain('<html lang="ta">');
    expect(html).toContain('Model paper #2');
    expect(html).toContain('Time: 5 min · 2 MCQs');
    expect(html).toContain('அளவீடு (2)');
  });

  it('numbers the questions and their five options', () => {
    expect(html).toContain('<b>1.</b>');
    expect(html).toContain('<b>2.</b>');
    expect(html.match(/<span class="n">\(\d\)<\/span>/g)).toHaveLength(10);
  });

  it('shows pictures from signed https links only', () => {
    expect(html).toContain('class="diagram" src="https://example.supabase.co/');
    expect(html).not.toContain('javascript:');
  });

  it('never turns server text into markup', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(escapeHtml(`a"b'c&`)).toBe('a&quot;b&#39;c&amp;');
  });

  it('has no answers: only the note that they are in the app', () => {
    expect(html).not.toMatch(/correct|answer key|✓/i);
    expect(html).toContain('Answers and explanations are in the Fizzix app.');
  });
});
