import {
  ReviewApproveAllRequest,
  ReviewApproveAllResponse,
  ReviewDetail,
  ReviewRejectRequest,
  ReviewSaveRequest,
  REPORTS_HIDE_AT,
  StudentReport,
  parseReviewQueue,
  reviewErrorCode,
} from '../src/index.ts';

const qid = 'c0000000-0000-4000-8000-000000000002';
const vid = 'c0000000-0000-4000-8000-0000000000aa';

describe('AD-08 review contracts', () => {
  it('parses queue rows and drops malformed ones', () => {
    const row = {
      question_id: qid,
      reasons: ['new_import'],
      opened_at: '2026-12-21T10:00:00Z',
      medium: 'ta',
      year: 2026,
      paper_number: 2,
      topic_code: '1.3',
      difficulty: 1,
      status: 'draft',
      source: 'past_paper',
      stem: 'கேள்வி',
      reports: 0,
      total: 1,
    };
    expect(parseReviewQueue([row, { ...row, reasons: [] }, null])).toEqual([row]);
    expect(parseReviewQueue('nope')).toEqual([]);
  });

  it('accepts a detail with picture options and an empty explanation', () => {
    const detail = ReviewDetail.safeParse({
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
        id: vid,
        number: 1,
        stem: 'கேள்வி',
        options: ['அ', { image: `${qid}/option-2.png` }, 'இ', 'ஈ', 'உ'],
        diagram_path: null,
        model: 'claude-opus-5-5',
        prompt_version: 'extract-questions.v1',
      },
      correct_option: 3,
      explanation: {},
      items: [{ reason: 'new_import', details: {}, opened_at: '2026-12-21T10:00:00Z' }],
      reports: [{ reason: 'other', note: null, version: 1, created_at: '2026-12-25T10:00:00Z' }],
      scan_path: '2026/b0000000-0000-0000-0000-000000000001.pdf',
      scheme_path: null,
    });
    expect(detail.success).toBe(true);
  });

  it('AD-09: reads report counts and the open reports, without who sent them', () => {
    const row = {
      question_id: qid,
      reasons: ['student_reports'],
      opened_at: '2026-12-25T10:00:00Z',
      medium: 'si',
      year: null,
      paper_number: null,
      topic_code: null,
      difficulty: 2,
      status: 'in_review',
      source: 'ai_variant',
      stem: 'ප්‍රශ්නය',
      reports: 3,
      total: 1,
    };
    expect(parseReviewQueue([row])[0]?.reports).toBe(3);
    const { reports: _omitted, ...older } = row;
    expect(parseReviewQueue([older])[0]?.reports).toBe(0);

    const report = { reason: 'wrong_answer', note: 'Answer is (3)', version: 1, created_at: 'x' };
    expect(StudentReport.safeParse(report).success).toBe(true);
    expect(StudentReport.safeParse({ ...report, reason: 'spam' }).success).toBe(false);
    expect(StudentReport.parse({ ...report, user_id: qid })).not.toHaveProperty('user_id');
    expect(REPORTS_HIDE_AT).toBe(3);
  });

  it('checks a correction before it is sent', () => {
    const base = {
      p_question_id: qid,
      p_base_version_id: vid,
      p_stem: 'கேள்வி இரண்டு',
      p_options: ['அ', { image: `${qid}/option-2.png` }, 'இ', 'ஈ', 'உ'],
      p_correct_option: 3,
      p_topic_code: '8.4',
      p_difficulty: 2,
    };
    expect(ReviewSaveRequest.safeParse(base).success).toBe(true);
    expect(ReviewSaveRequest.safeParse({ ...base, p_options: ['அ', 'ஆ', 'இ', 'ஈ'] }).success).toBe(
      false,
    );
    expect(
      ReviewSaveRequest.safeParse({ ...base, p_options: ['அ', ' ', 'இ', 'ஈ', 'உ'] }).success,
    ).toBe(false);
    expect(
      ReviewSaveRequest.safeParse({
        ...base,
        p_options: [
          'அ',
          { image: 'c0000000-0000-4000-8000-000000000009/option-2.png' },
          'இ',
          'ஈ',
          'உ',
        ],
      }).success,
    ).toBe(false);
    expect(ReviewSaveRequest.safeParse({ ...base, p_topic_code: 'eight' }).success).toBe(false);
    expect(ReviewSaveRequest.safeParse({ ...base, p_correct_option: 6 }).success).toBe(false);
  });

  it('needs a reason to reject', () => {
    expect(
      ReviewRejectRequest.safeParse({ p_question_id: qid, p_version_id: vid, p_note: ' ' }).success,
    ).toBe(false);
    expect(
      ReviewRejectRequest.safeParse({
        p_question_id: qid,
        p_version_id: vid,
        p_note: 'Diagram missing',
      }).success,
    ).toBe(true);
  });

  it('approves all only with the count the admin saw', () => {
    expect(
      ReviewApproveAllRequest.safeParse({ p_expected: 49, p_year: 2016, p_medium: 'ta' }).success,
    ).toBe(true);
    expect(ReviewApproveAllRequest.safeParse({ p_expected: 0 }).success).toBe(false);
    expect(ReviewApproveAllRequest.safeParse({}).success).toBe(false);
    expect(ReviewApproveAllRequest.safeParse({ p_expected: 3, p_medium: 'en' }).success).toBe(
      false,
    );
    expect(ReviewApproveAllResponse.parse({ approved: 3, skipped: 1 })).toEqual({
      approved: 3,
      skipped: 1,
    });
    expect(reviewErrorCode('queue_changed')).toBe('queue_changed');
  });

  it('maps database errors to known codes only', () => {
    expect(reviewErrorCode('version_changed')).toBe('version_changed');
    expect(reviewErrorCode('relation "questions" does not exist')).toBe('unknown');
    expect(reviewErrorCode(undefined)).toBe('unknown');
  });
});
