import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadSharedPaper } from '@/lib/shared-paper';
import { en } from '@/i18n/en';

// ST-33 · the shared paper page's data: questions only, the app name and the download link.

// A made-up link id with the right shape (22 base64url characters).
const TOKEN = 'a'.repeat(11) + 'B'.repeat(11);
const Q = '6f3b23c3-b190-5bfa-9f5a-3cb577516bfe';
const paper = {
  app_name: 'Fizzix',
  download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
  medium: 'ta',
  total: 1,
  minutes: 2,
  units: [{ names: { ta: 'அளவீடு' }, count: 1 }],
  items: [
    {
      position: 1,
      stem: 'வினா',
      options: ['1', { image: `${Q}/option-2.png` }, '3', '4', '5'],
      diagram_path: `${Q}/diagram.png`,
    },
  ],
};

function client(rpc: { data: unknown; error: unknown }) {
  const createSignedUrls = vi.fn(async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://cdn.test/${path}?sig`, error: null })),
    error: null,
  }));
  const fake = {
    rpc: vi.fn(async () => rpc),
    storage: { from: vi.fn(() => ({ createSignedUrls })) },
  };
  return { fake: fake as unknown as SupabaseClient, rpc: fake.rpc, createSignedUrls };
}

describe('loadSharedPaper', () => {
  it('reads the paper by its token and signs its pictures', async () => {
    const c = client({ data: paper, error: null });
    const load = await loadSharedPaper(c.fake, TOKEN);
    expect(c.rpc).toHaveBeenCalledWith('get_shared_paper', { p_token: TOKEN });
    expect(load.status).toBe('ready');
    if (load.status !== 'ready') return;
    expect(load.paper.app_name).toBe('Fizzix');
    expect(load.paper.download_url).toMatch(/^https:\/\/play\.google\.com\//);
    expect(c.createSignedUrls).toHaveBeenCalledWith(
      [`${Q}/diagram.png`, `${Q}/option-2.png`],
      3600,
    );
    expect(Object.keys(load.pictures)).toHaveLength(2);
  });

  it('refuses data that carries an answer, explanation or ids', async () => {
    for (const leaked of [
      { ...paper, items: [{ ...paper.items[0], correct_option: 2 }] },
      { ...paper, items: [{ ...paper.items[0], explanation: {} }] },
      { ...paper, set_id: '00000000-0000-0000-0000-000000000000' },
    ]) {
      expect(
        (await loadSharedPaper(client({ data: leaked, error: null }).fake, TOKEN)).status,
      ).toBe('error');
    }
  });

  it('an unknown or expired link is "gone"; a malformed one is not even asked for', async () => {
    const c = client({ data: null, error: { message: 'unknown_paper', code: 'P0002' } });
    expect((await loadSharedPaper(c.fake, TOKEN)).status).toBe('gone');
    const bad = client({ data: paper, error: null });
    expect((await loadSharedPaper(bad.fake, "x' or 1=1")).status).toBe('gone');
    expect(bad.rpc).not.toHaveBeenCalled();
  });

  it('any other failure is an error, with nothing from the server shown', async () => {
    const c = client({ data: null, error: { message: 'permission denied', code: '42501' } });
    expect(await loadSharedPaper(c.fake, TOKEN)).toEqual({ status: 'error' });
  });
});

describe('shared page text', () => {
  it('says the answers are in the app, with its name', () => {
    expect(en.shared.answersInApp('Fizzix')).toBe(
      'This paper has questions only. Answers and explanations are in the Fizzix app.',
    );
  });
  it('gives the number of MCQs and the time', () => {
    expect(en.shared.meta(10, 24)).toBe('10 MCQs · 24 min');
    expect(en.shared.meta(50, 120)).toBe('50 MCQs · 2 h');
    expect(en.shared.meta(30, 72)).toBe('30 MCQs · 1 h 12 min');
  });
});
