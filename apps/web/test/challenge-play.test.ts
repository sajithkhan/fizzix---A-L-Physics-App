import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  finishPlay,
  playStorageKey,
  saveAnswer,
  signPictures,
  startPlay,
  toPlayError,
  whatsappShareUrl,
} from '@/lib/challenge-play';
import { en } from '@/i18n/en';

// GU-02 · play a challenge in the browser: nickname only, questions without answers,
// the server's clock and score.

const TOKEN = 'a'.repeat(11) + 'B'.repeat(11);
const PLAY = 'c'.repeat(11) + 'D'.repeat(11);
const play = {
  play_token: PLAY,
  nickname: 'Kavi',
  time_limit_seconds: 360,
  seconds_left: 359,
  finished: false,
  medium: 'ta',
  items: [
    { position: 1, stem: 'வினா 1', options: ['1', '2', '3', '4', '5'], diagram_path: null },
    {
      position: 2,
      stem: 'வினா 2',
      options: ['a', { image: 'b0000000-0000-4000-8000-000000000002/o2.png' }, 'c', 'd', 'e'],
      diagram_path: 'b0000000-0000-4000-8000-000000000002/d.png',
    },
  ],
  answers: [],
};

function client(rpc: { data: unknown; error: unknown }) {
  const signed = vi.fn(async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://x/${path}`, error: null })),
    error: null,
  }));
  const fake = {
    rpc: vi.fn(async () => rpc),
    storage: { from: vi.fn(() => ({ createSignedUrls: signed })) },
  };
  return { fake: fake as unknown as SupabaseClient, rpc: fake.rpc, signed };
}

describe('startPlay', () => {
  it('accepts with a nickname only', async () => {
    const c = client({ data: play, error: null });
    expect(await startPlay(c.fake, TOKEN, 'Kavi', null)).toEqual({ ok: true, value: play });
    expect(c.rpc).toHaveBeenCalledWith('start_challenge_play', {
      p_token: TOKEN,
      p_nickname: 'Kavi',
      p_play_token: null,
    });
  });

  it('resumes with the play token this browser kept', async () => {
    const c = client({ data: play, error: null });
    await startPlay(c.fake, TOKEN, '', PLAY);
    expect(c.rpc).toHaveBeenCalledWith('start_challenge_play', {
      p_token: TOKEN,
      p_nickname: '',
      p_play_token: PLAY,
    });
  });

  it('a malformed link is never sent', async () => {
    const c = client({ data: play, error: null });
    expect(await startPlay(c.fake, 'nope', 'Kavi', null)).toEqual({
      ok: false,
      error: 'unknown_challenge',
    });
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('refuses a reply that carries answers', async () => {
    const leaked = {
      ...play,
      items: [{ ...play.items[0], correct_option: 2 }],
    };
    expect(await startPlay(client({ data: leaked, error: null }).fake, TOKEN, 'K', null)).toEqual({
      ok: false,
      error: 'internal',
    });
  });

  it('maps server codes; never shows the server message', async () => {
    for (const code of ['invalid_nickname', 'challenge_expired', 'rate_limited'] as const) {
      const c = client({ data: null, error: { message: code, code: 'P0002' } });
      expect(await startPlay(c.fake, TOKEN, 'K', null)).toEqual({ ok: false, error: code });
    }
    const c = client({ data: null, error: { message: 'relation "x" does not exist' } });
    expect(await startPlay(c.fake, TOKEN, 'K', null)).toEqual({ ok: false, error: 'internal' });
  });
});

describe('saveAnswer and finishPlay', () => {
  it('saving returns only the time left', async () => {
    const c = client({ data: { saved: true, seconds_left: 300 }, error: null });
    expect(await saveAnswer(c.fake, PLAY, 2, 4)).toEqual({ ok: true, value: 300 });
    expect(c.rpc).toHaveBeenCalledWith('save_challenge_answer', {
      p_play_token: PLAY,
      p_position: 2,
      p_selected: 4,
    });
  });

  it('time up is its own error', async () => {
    const c = client({ data: null, error: { message: 'time_up' } });
    expect(await saveAnswer(c.fake, PLAY, 1, 1)).toEqual({ ok: false, error: 'time_up' });
  });

  it('a dropped connection says so', async () => {
    const fake = {
      rpc: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    } as unknown as SupabaseClient;
    expect(await saveAnswer(fake, PLAY, 1, 1)).toEqual({ ok: false, error: 'network' });
  });

  it('finishing returns my score and time from the server', async () => {
    const result = {
      nickname: 'Kavi',
      score: 2,
      total: 3,
      seconds: 95,
      sender: 'Arjun',
      sender_score: 2,
      sender_seconds: 60,
      outcome: 'lost',
    };
    const c = client({ data: result, error: null });
    expect(await finishPlay(c.fake, PLAY)).toEqual({ ok: true, value: result });
    expect(c.rpc).toHaveBeenCalledWith('finish_challenge_play', { p_play_token: PLAY });
  });
});

describe('pictures and storage', () => {
  it('signs the diagram and picture options only', async () => {
    const c = client({ data: null, error: null });
    const urls = await signPictures(c.fake, play as never);
    expect(c.signed).toHaveBeenCalledWith(
      ['b0000000-0000-4000-8000-000000000002/d.png', 'b0000000-0000-4000-8000-000000000002/o2.png'],
      3600,
    );
    expect(urls['b0000000-0000-4000-8000-000000000002/d.png']).toBe(
      'https://x/b0000000-0000-4000-8000-000000000002/d.png',
    );
  });

  it('keeps the play token per challenge', () => {
    expect(playStorageKey(TOKEN)).toBe(`challenge-play:${TOKEN}`);
  });
});

describe('copy', () => {
  it('has a message for every error, in plain English', () => {
    for (const code of [
      'invalid_nickname',
      'challenge_expired',
      'unknown_challenge',
      'unknown_play',
      'play_finished',
      'time_up',
      'rate_limited',
      'network',
      'internal',
    ] as const) {
      expect(en.play.errors[code]).toMatch(/^[A-Z]/);
      expect(toPlayError({ message: code })).toBe(code);
    }
  });
});

describe('GU-03 sharing', () => {
  it('a WhatsApp link with the text filled in', () => {
    expect(whatsappShareUrl('I got 7/10! https://x.app/c/abc')).toBe(
      'https://wa.me/?text=I%20got%207%2F10!%20https%3A%2F%2Fx.app%2Fc%2Fabc',
    );
  });

  it('my result says who won and links the same challenge', () => {
    const text = en.play.shareResultText({
      score: 7,
      total: 10,
      clock: '4:05',
      sender: 'Arjun',
      app: 'Fizzix',
      outcome: 'won',
      url: 'https://x.app/c/abc',
    });
    expect(text).toBe(
      "I got 7/10 (4:05) in Arjun's Fizzix challenge and won! Try the same questions: https://x.app/c/abc",
    );
  });

  it('a new challenge gives my score to beat', () => {
    expect(
      en.play.shareChallengeText({
        score: 7,
        total: 10,
        clock: '4:05',
        url: 'https://x.app/c/abc',
      }),
    ).toBe('I got 7/10 in 4:05 on these 10 MCQs. Can you beat me? https://x.app/c/abc');
  });

  it('the title names the winner', () => {
    expect(en.play.resultTitle.won('Kavi')).toBe('You won, Kavi!');
    expect(en.play.resultTitle.lost('Arjun')).toBe('Arjun won this time');
    expect(en.play.resultTitle.draw()).toBe("It's a draw!");
  });
});
