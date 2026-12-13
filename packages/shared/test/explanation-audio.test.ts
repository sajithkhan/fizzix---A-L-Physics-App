import { GetExplanationAudioResponse } from '../src/index.ts';

// ST-22 · get_explanation_audio's reply, as the app parses it.
describe('GetExplanationAudioResponse', () => {
  const theory = { part: 'theory', ref: null, path: 'v1/c1/theory.mp3', duration_ms: 6000 };

  it('accepts parts in play order, and an empty list', () => {
    const reply = {
      parts: [
        theory,
        { part: 'step', ref: 1, path: 'v1/c1/step-1.mp3', duration_ms: 5000 },
        { part: 'wrong_option', ref: 3, path: 'v1/c1/wrong-3.mp3', duration_ms: 3000 },
      ],
    };
    expect(GetExplanationAudioResponse.parse(reply)).toEqual(reply);
    expect(GetExplanationAudioResponse.parse({ parts: [] })).toEqual({ parts: [] });
  });

  it('rejects anything the server should never send', () => {
    for (const bad of [
      { parts: [{ ...theory, correct_option: 2 }] }, // a leaked answer field
      { parts: [theory], explanation: {} },
      { parts: [{ ...theory, part: 'answer' }] },
      { parts: [{ ...theory, duration_ms: 0 }] },
      { parts: [{ ...theory, path: '' }] },
      { parts: [{ ...theory, ref: 0 }] },
      {},
    ]) {
      expect(GetExplanationAudioResponse.safeParse(bad).success).toBe(false);
    }
  });
});
