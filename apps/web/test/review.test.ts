import { describe, expect, it } from 'vitest';
import type { ReviewDetail } from '@fizzix/shared';
import { buildSaveRequest, draftFrom, errorCodeOf, isEdited, setOption } from '../src/lib/review';

const qid = 'c0000000-0000-4000-8000-000000000002';
const detail: ReviewDetail = {
  question_id: qid,
  status: 'draft',
  source: 'past_paper',
  medium: 'ta',
  difficulty: 1,
  topic_code: '1.3',
  year: 2026,
  paper_number: 2,
  live_version_id: null,
  version: {
    id: 'c0000000-0000-4000-8000-0000000000aa',
    number: 1,
    stem: 'கேள்வி இரண்டு',
    options: ['அ', { image: `${qid}/option-2.png` }, 'இ', 'ஈ', 'உ'],
    diagram_path: null,
    model: null,
    prompt_version: null,
  },
  correct_option: 3,
  explanation: {},
  items: [],
  reports: [],
  context: null,
  blocked_names: [],
  scan_path: null,
  scheme_path: null,
};

describe('AD-08 review form', () => {
  it('starts unedited', () => {
    expect(isEdited(detail, draftFrom(detail))).toBe(false);
  });
  it('notices each kind of change', () => {
    const draft = draftFrom(detail);
    expect(isEdited(detail, { ...draft, stem: 'கேள்வி 2' })).toBe(true);
    expect(isEdited(detail, { ...draft, options: setOption(draft.options, 4, 'ஊ') })).toBe(true);
    expect(isEdited(detail, { ...draft, correctOption: 4 })).toBe(true);
    expect(isEdited(detail, { ...draft, topicCode: '8.4' })).toBe(true);
    expect(isEdited(detail, { ...draft, difficulty: 2 })).toBe(true);
    expect(isEdited(detail, { ...draft, stem: ' கேள்வி இரண்டு ' })).toBe(false);
  });
  it('keeps picture options when a text option is edited', () => {
    const options = setOption(draftFrom(detail).options, 0, 'புதிய');
    expect(options[1]).toEqual({ image: `${qid}/option-2.png` });
    expect(setOption(options, 9, 'x')).toBe(options);
  });
  it('builds the save request against the version on screen', () => {
    const result = buildSaveRequest(detail, { ...draftFrom(detail), correctOption: 4 });
    expect(result).toMatchObject({
      ok: true,
      request: { p_base_version_id: detail.version.id, p_correct_option: 4 },
    });
  });
  it('explains what is wrong before sending', () => {
    const draft = draftFrom(detail);
    expect(buildSaveRequest(detail, { ...draft, stem: 'x' })).toEqual({
      ok: false,
      error: 'invalid_stem',
    });
    expect(
      buildSaveRequest(detail, { ...draft, options: setOption(draft.options, 0, ' ') }),
    ).toEqual({
      ok: false,
      error: 'invalid_options',
    });
    expect(buildSaveRequest(detail, { ...draft, correctOption: null })).toEqual({
      ok: false,
      error: 'invalid_answer',
    });
    expect(buildSaveRequest(detail, { ...draft, topicCode: '' })).toEqual({
      ok: false,
      error: 'invalid_topic',
    });
  });
  it('maps server errors without showing raw text', () => {
    expect(errorCodeOf({ message: 'version_changed' })).toBe('version_changed');
    expect(errorCodeOf({ message: 'duplicate key value violates unique constraint' })).toBe(
      'unknown',
    );
    expect(errorCodeOf(null)).toBe('unknown');
  });
});
