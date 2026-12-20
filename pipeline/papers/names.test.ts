/**
 * AD-02 · Upload past papers
 * AC1 Upload takes year, medium (Tamil / Sinhala) and part (MCQ).
 * The admin names each file in the inbox; the name says what it is.
 */
import { deepStrictEqual as assertEquals } from 'node:assert/strict';
import { parsePaperName } from './names.ts';

const NOW = 2026;

Deno.test('a Tamil MCQ paper', () => {
  assertEquals(parsePaperName('2026_ta_paper1.pdf', NOW), {
    ok: true,
    year: 2026,
    medium: 'ta',
    kind: 'paper',
  });
});

Deno.test('a Sinhala MCQ paper, with the names people actually use', () => {
  for (const name of [
    '2025_si_paper1.pdf',
    '2025_sin_paper1.pdf',
    '2025_Sinhala_Paper1.PDF',
    '2025-si-mcq.pdf',
  ]) {
    assertEquals(
      parsePaperName(name, NOW),
      { ok: true, year: 2025, medium: 'si', kind: 'paper' },
      name,
    );
  }
});

Deno.test('Tamil spelled out', () => {
  assertEquals(parsePaperName('2024_tamil_phy_paper1.pdf', NOW), {
    ok: true,
    year: 2024,
    medium: 'ta',
    kind: 'paper',
  });
});

Deno.test('a marking scheme needs no medium', () => {
  for (const name of [
    '2026_answers.pdf',
    '2026_phy_mcq_answers.pdf',
    '2026_marking_scheme.pdf',
    '2026_scheme.pdf',
  ]) {
    assertEquals(
      parsePaperName(name, NOW),
      { ok: true, year: 2026, medium: null, kind: 'answers' },
      name,
    );
  }
});

Deno.test('a marking scheme may name its medium', () => {
  assertEquals(parsePaperName('2026_si_answers.pdf', NOW), {
    ok: true,
    year: 2026,
    medium: 'si',
    kind: 'answers',
  });
});

Deno.test('names that do not say what the file is are refused', () => {
  for (const name of [
    'scan.pdf',
    '2026_paper1.pdf', // no medium
    '2026_en_paper1.pdf', // no English medium
    '2026_ta_paper2.pdf', // only Paper I (MCQ)
    '2026_ta_paper1.docx',
    '26_ta_paper1.pdf',
  ]) {
    assertEquals(parsePaperName(name, NOW), { ok: false, reason: 'bad_name' }, name);
  }
});

Deno.test('years outside the exam range are refused', () => {
  assertEquals(parsePaperName('1989_ta_paper1.pdf', NOW), { ok: false, reason: 'bad_year' });
  assertEquals(parsePaperName('2028_ta_paper1.pdf', NOW), { ok: false, reason: 'bad_year' });
  assertEquals(parsePaperName('2027_ta_paper1.pdf', NOW).ok, true); // next year's paper, uploaded early
});
