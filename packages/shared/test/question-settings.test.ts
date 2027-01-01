import {
  PromptSettings,
  blockedNameErrorCode,
  blockedNameSaveRequest,
  findBlockedNames,
} from '../src/index.ts';

// ST-62 · questions never name real people, brands or schools.

describe('findBlockedNames', () => {
  const names = ['Keells', 'Royal College', 'கீல்ஸ்', 'St. Anne'];
  it('finds an English name in any case, as a whole word only', () => {
    expect(findBlockedNames('Buy milk at KEELLS today', names)).toEqual(['Keells']);
    expect(findBlockedNames('Keellsville road', names)).toEqual([]);
    expect(findBlockedNames('A boy from Royal College, Colombo', names)).toEqual(['Royal College']);
    expect(findBlockedNames('St. Anne’s bell', names)).toEqual(['St. Anne']);
    expect(findBlockedNames('StX Anne', names)).toEqual([]);
  });
  it('finds a Tamil name anywhere', () => {
    expect(findBlockedNames('கீல்ஸ் கடையில் பால்', names)).toEqual(['கீல்ஸ்']);
  });
  it('a setting with no real name passes', () => {
    expect(findBlockedNames('A three-wheeler brakes on Galle Road', names)).toEqual([]);
  });
});

describe('blockedNameSaveRequest', () => {
  it('trims and keeps plain names', () => {
    expect(
      blockedNameSaveRequest.parse({ p_term: '  Royal   College ', p_kind: 'school', p_note: '' }),
    ).toEqual({
      p_term: 'Royal College',
      p_kind: 'school',
      p_note: null,
    });
  });
  it('refuses short names, special characters and unknown kinds', () => {
    expect(
      blockedNameSaveRequest.safeParse({ p_term: 'ab', p_kind: 'brand', p_note: null }).success,
    ).toBe(false);
    expect(
      blockedNameSaveRequest.safeParse({ p_term: 'a(b)+', p_kind: 'brand', p_note: null }).success,
    ).toBe(false);
    expect(
      blockedNameSaveRequest.safeParse({ p_term: 'Someone', p_kind: 'actor', p_note: null })
        .success,
    ).toBe(false);
  });
});

it('reads the prompt settings and server error codes', () => {
  expect(
    PromptSettings.parse({
      contexts: [{ slug: 'transport', name: 'Transport', guidance: 'A three-wheeler braking.' }],
      blocked_names: ['Keells'],
    }).contexts[0]!.slug,
  ).toBe('transport');
  expect(blockedNameErrorCode('name_taken')).toBe('name_taken');
  expect(blockedNameErrorCode('boom')).toBe('unknown');
});
