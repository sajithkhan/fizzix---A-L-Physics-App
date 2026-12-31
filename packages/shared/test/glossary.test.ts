import { glossaryErrorCode, glossarySaveRequest, normaliseConcept } from '../src/index.ts';

describe('AD-10 glossary contract', () => {
  const request = glossarySaveRequest(['ta', 'si']);
  const ok = {
    p_id: null,
    p_subject: 'physics',
    p_concept: ' electromotive  force',
    p_terms: { ta: ' மின்னியக்க விசை', si: 'විද්‍යුත් ගාමක බලය' },
    p_note: '',
  };

  it('trims what it sends and keeps an empty note as none', () => {
    expect(request.parse(ok)).toEqual({
      ...ok,
      p_concept: 'electromotive force',
      p_terms: { ta: 'மின்னியக்க விசை', si: 'විද්‍යුත් ගාමක බලය' },
      p_note: null,
    });
    expect(normaliseConcept('  a \n b ')).toBe('a b');
  });

  it('needs exactly the exam mediums', () => {
    expect(request.safeParse({ ...ok, p_terms: { ta: 'விசை' } }).success).toBe(false);
    expect(request.safeParse({ ...ok, p_terms: { ...ok.p_terms, en: 'emf' } }).success).toBe(false);
    expect(request.safeParse({ ...ok, p_terms: { ta: 'x'.repeat(121), si: 'y' } }).success).toBe(
      false,
    );
  });

  it('maps server messages to codes', () => {
    expect(glossaryErrorCode('concept_taken')).toBe('concept_taken');
    expect(glossaryErrorCode('duplicate key value violates')).toBe('unknown');
  });
});
