/**
 * An in-memory stand-in for the Supabase client, for component tests of the sign-up screens.
 * It records every RPC and password call so tests can assert exactly what reached the server.
 */
import { getSupabase } from '@/lib/supabase';

const mockedGetSupabase = getSupabase as jest.MockedFunction<typeof getSupabase>;

/** ST-63 · a new student's rank (Bronze, 0 points) in January 2027. */
export const DEFAULT_RANK = {
  season: '2027-01-01',
  season_ends_at: '2027-01-31T18:30:00+00:00',
  days_left: 31,
  points: 0,
  tier: { slug: 'bronze', name: 'Bronze', colour: '#C2410C', min_points: 0 },
  next: { slug: 'silver', name: 'Silver', colour: '#94A3B8', min_points: 300 },
  tiers: [
    { slug: 'newton', name: 'Newton', colour: '#7C3AED', min_points: 2500 },
    { slug: 'diamond', name: 'Diamond', colour: '#60A5FA', min_points: 1500 },
    { slug: 'gold', name: 'Gold', colour: '#FBBF24', min_points: 800 },
    { slug: 'silver', name: 'Silver', colour: '#94A3B8', min_points: 300 },
    { slug: 'bronze', name: 'Bronze', colour: '#C2410C', min_points: 0 },
  ],
  rules: { correct: 10, hard: 5, fizzle: 20, challenge_win: 30 },
};

export type FakeError = { message: string; code?: string; status?: number } | null;

export const NOTICE = { version: '2026-11', url: 'https://example.lk/privacy' };

export interface FakeBackendOptions {
  completed?: boolean;
  takenUsernames?: string[];
  saveError?: FakeError;
  consentError?: FakeError;
  /** Error code the set-password Edge Function answers with. */
  passwordErrorCode?: string;
  /** Error code the login Edge Function answers with ('network' = unreachable). */
  loginErrorCode?: string;
  /** Start without a session (signed out). */
  signedOut?: boolean;
  /** Error codes the password-reset Edge Functions answer with. */
  resetRequestErrorCode?: string;
  resetPasswordErrorCode?: string;
  /** Error code the change-password Edge Function answers with. */
  changePasswordErrorCode?: string;
  /** Error code the delete-account Edge Function answers with. */
  deleteAccountErrorCode?: string;
  /** ST-06: this session is no longer the account's active one. */
  sessionActive?: boolean;
  /** ST-06: Auth refuses to refresh this session (signed in elsewhere). */
  refreshRefused?: boolean;
  /** Logging out fails as if offline. */
  signOutError?: boolean;
  completeError?: FakeError;
  /** Writing a profile row (.update) fails, e.g. offline. */
  updateError?: FakeError;
  examYears?: number[];
  notice?: { version: string; url: string } | null;
  /** Notice versions this student has accepted. */
  accepted?: string[];
  ageBand?: '16_plus' | 'under_16' | null;
  /** Loading the privacy notice fails (e.g. a server permission error). */
  noticeError?: FakeError;
  /** ST-08: syllabus units (default: the first three), the student's targets, and failures. */
  units?: FakeUnit[];
  targets?: Array<{ unitId: string; target: number; done?: number }>;
  targetsError?: FakeError;
  unitsError?: FakeError;
  addTargetError?: FakeError;
  /** ST-11: changing or removing a target fails. */
  setTargetError?: FakeError;
  removeTargetError?: FakeError;
  /** ST-12: days in a row with 5+ MCQs, or a failure. */
  streak?: number;
  streakError?: FakeError;
  /** ST-14: per unit, questions in my medium and how many I answered, overall and per level. */
  progress?: Record<string, FakeProgress>;
  myUnitsError?: FakeError;
  /** ST-14: starting a practice set fails (e.g. free_limit_reached). */
  practiceError?: FakeError;
  /** ST-31 · create_model_paper fails with this. */
  paperError?: FakeError;
  /** ST-31 · questions the bank holds per unit for a paper (default: all asked). */
  paperBank?: Record<string, number>;
  /** ST-32 · sitting the paper: questions (default 3, unit 1), time, saved answers, errors. */
  paperItems?: number;
  paperSecondsLeft?: number;
  paperAnswers?: Array<{ item_id: string; selected: number }>;
  paperStartError?: FakeError;
  paperSaveError?: FakeError;
  paperFinishError?: FakeError;
  /** ST-33 · create_paper_share fails (for example premium_required on the free plan). */
  paperShareError?: FakeError;
  /** ST-34 · get_model_paper_print fails (for example premium_required on the free plan). */
  paperPrintError?: FakeError;
  /** ST-15: every served question's answer (default 3), and an error for submit_answer. */
  correctOption?: number;
  answerError?: FakeError;
  /** ST-21: report_error fails, or says the question was already reported. */
  reportError?: FakeError;
  alreadyReported?: boolean;
  /** ST-35 · finish_practice_set fails with this, or returns these time/XP/level values. */
  setResultError?: FakeError;
  /** ST-35 · finish_practice_set never answers (to see the loading state). */
  setResultPending?: boolean;
  setResultSeconds?: number;
  setResultSpeedXp?: number;
  /** ST-35 · XP the student had before this set (default 0); levels are 200 XP. */
  xpBefore?: number;
  /** GU-01 · what get_challenge returns (default: Arjun's open challenge), or its error. */
  invite?: Record<string, unknown>;
  inviteError?: FakeError;
  /**
   * ST-60 · get_fizzle / start_fizzle / answer_fizzle: what each call returns (default: no
   * Fizzle in my medium yet, a streak of 0).
   */
  fizzle?(name: string, args: unknown): { data: unknown; error: FakeError | null };
  /** ST-63 · what get_my_rank returns (default: Bronze, 0 points), or its error. */
  rank?: Record<string, unknown>;
  rankError?: FakeError;
  /**
   * ST-64/65 · get_my_squad / create_squad / remove_squad_member / transfer_squad_captain /
   * get_squad_invite / join_squad / leave_squad / get_squad_battles / create_squad_battle /
   * play_squad_battle / get_squad_league / cheer_squad: what each call returns (default: no squad; Premium students may create
   * one; every code is unknown; no battles).
   */
  squad?(name: string, args: unknown): { data: unknown; error: FakeError | null };
  /**
   * ST-68 · get_my_mistakes / start_review_set: what each call returns (default: no mistakes
   * yet; nothing due).
   */
  mistakes?(name: string, args: unknown): { data: unknown; error: FakeError | null };
  /** ST-38 · what get_my_challenges returns (default: none sent yet), or its error. */
  myChallenges?: Record<string, unknown>;
  myChallengesError?: FakeError;
  /** ST-36 · create_challenge fails with this. */
  challengeError?: FakeError;
  /** ST-20: get_similar_question fails (e.g. no_similar). */
  similarError?: FakeError;
  /** ST-17: the explanation submit_answer returns. */
  explanation?: Record<string, unknown>;
  /** ST-15: where the served questions come from (default ai_variant). */
  source?: 'past_paper' | 'ai_variant' | 'photo_ai';
  /** ST-43: my_plan – Premium or not, and how my_plan fails. */
  premium?: boolean;
  planError?: FakeError;
  /** ST-43: the monthly price my_plan returns (default 1999). */
  priceLkr?: number;
  /** ST-45: mobile networks in app_config.payment_carriers (null = not set). */
  carriers?: string[] | null;
  /** ST-46: the Premium subscription my_plan returns (default: active Play, renews 8 Jan 2027). */
  subscription?: { status: string; source: string; period_end: string; renews: boolean };
  /** ST-46: after verify-purchase, the subscription is this (e.g. cancelled in Play). */
  verifiedSubscription?: { status: string; source: string; period_end: string; renews: boolean };
  /** ST-44: how verify-purchase answers ('network' = no answer). Default: Premium opens. */
  verifyErrorCode?: string;
  /** ST-44: how play_purchase_context fails. */
  purchaseContextError?: FakeError;
  /** ST-22: the explanation audio get_explanation_audio returns (default: AUDIO_PARTS). */
  audioParts?: Array<{ part: string; ref: number | null; path: string; duration_ms: number }>;
  audioError?: FakeError;
  /** ST-22: Storage refuses to sign the audio links. */
  signError?: FakeError;
  /** AD-03: overrides for the first served question (pictures: diagram_path, options). */
  firstItem?: { diagram_path?: string | null; options?: unknown[] };
}

/** ST-22 · the default audio: theory, two steps, and the four wrong options of the sample. */
export const AUDIO_PARTS = [
  { part: 'theory', ref: null, path: 'v1/q/theory.mp3', duration_ms: 6000 },
  { part: 'step', ref: 1, path: 'v1/q/step-1.mp3', duration_ms: 4000 },
  { part: 'step', ref: 2, path: 'v1/q/step-2.mp3', duration_ms: 4000 },
  { part: 'wrong_option', ref: 1, path: 'v1/q/wrong-1.mp3', duration_ms: 3000 },
  { part: 'wrong_option', ref: 2, path: 'v1/q/wrong-2.mp3', duration_ms: 3000 },
  { part: 'wrong_option', ref: 4, path: 'v1/q/wrong-4.mp3', duration_ms: 3000 },
  { part: 'wrong_option', ref: 5, path: 'v1/q/wrong-5.mp3', duration_ms: 3000 },
];

export interface FakeProgress {
  questions: number;
  done: number;
  topics?: Array<Record<string, string>>;
  levels?: Partial<Record<1 | 2 | 3, { questions: number; done: number }>>;
}

export interface FakeUnit {
  id: string;
  position: number;
  names: Record<string, string>;
}

export const UNITS: FakeUnit[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    position: 1,
    names: { en: 'Measurement', ta: 'அளவீடு', si: 'මිනුම්' },
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    position: 2,
    names: { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' },
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    position: 3,
    names: { en: 'Oscillations and Waves', ta: 'அலைவுகளும் அலைகளும்', si: 'දෝලන හා තරංග' },
  },
];

export function fakeBackend(opts: FakeBackendOptions = {}) {
  const calls = {
    rpc: [] as Array<[string, unknown]>,
    functions: [] as Array<[string, unknown]>,
    setSession: [] as unknown[],
    signOut: [] as unknown[],
    verifyOtp: [] as unknown[],
    /** ST-22: [bucket, paths, seconds] for every signed-link request. */
    signedUrls: [] as Array<[string, string[], number]>,
    /** Rows written with .update(): [table, values, id]. */
    updates: [] as Array<[string, unknown, unknown]>,
  };
  let completed = opts.completed ?? false;
  let premiumNow = opts.premium ?? false;
  let subscriptionNow = opts.subscription ?? {
    status: 'active',
    source: 'play',
    // 8 Jan 2027, 15:30 Sri Lanka time.
    period_end: '2027-01-08T10:00:00+00:00',
    renews: true,
  };
  let notice = opts.notice === undefined ? NOTICE : opts.notice;
  const accepted = new Set(opts.accepted ?? (completed && notice ? [notice.version] : []));
  let ageBand = opts.ageBand ?? null;
  let signedIn = !opts.signedOut;
  const units = opts.units ?? UNITS;
  // ST-32 · a paper being sat: its questions and the choices saved so far.
  // ST-35: practice answers sent with submit_answer, by item.
  const practiceAnswers = new Map<string, number>();
  const paperSaved = new Map<string, number>(
    (opts.paperAnswers ?? []).map((a) => [a.item_id, a.selected]),
  );
  const paperItems = () =>
    Array.from({ length: opts.paperItems ?? 3 }, (_, i) => ({
      item_id: `50000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      position: i + 1,
      unit_id: units[0]!.id,
      stem: `வினா ${i + 1}: ஒரு பொருளின் திணிவு என்ன?`,
      options: ['1 kg', '2 kg', '3 kg', '4 kg', '5 kg'],
      diagram_path: null as string | null,
      difficulty: 1,
      source: 'past_paper',
    }));
  const targets = (opts.targets ?? []).map((tg) => ({ done: 0, ...tg }));
  let streak = opts.streak ?? 0;

  const query = (table: string) => {
    let key: unknown = null;
    const chain = {
      select: () => chain,
      update: (values: unknown) => ({
        eq: (_col: string, id: unknown) => {
          if (opts.updateError) return Promise.resolve({ data: null, error: opts.updateError });
          calls.updates.push([table, values, id]);
          return Promise.resolve({ data: null, error: null });
        },
      }),
      order: () =>
        table === 'units'
          ? Promise.resolve(
              opts.unitsError
                ? { data: null, error: opts.unitsError }
                : { data: units, error: null },
            )
          : Promise.resolve({ data: [], error: null }),
      eq: (_col: string, value: unknown) => {
        key = value;
        return chain;
      },
      maybeSingle: () => {
        if (table === 'profiles') {
          return Promise.resolve({
            data: {
              account_completed_at: completed ? '2026-11-27T10:00:00Z' : null,
              age_band: ageBand,
              display_name: completed ? 'Arjun Kumar' : null,
              exam_year: completed ? 2027 : null,
              stream: completed ? 'bio' : null,
            },
            error: null,
          });
        }
        if (table === 'app_config' && key === 'exam_years') {
          return Promise.resolve({
            data: { value: opts.examYears ?? [2026, 2027, 2028] },
            error: null,
          });
        }
        if (table === 'app_config' && key === 'payment_carriers') {
          return Promise.resolve({
            data: opts.carriers === null ? null : { value: opts.carriers ?? ['Dialog', 'Airtel'] },
            error: null,
          });
        }
        if (table === 'app_config' && key === 'free_monthly_mcq_per_unit') {
          return Promise.resolve({ data: { value: 5 }, error: null });
        }
        if (table === 'app_config' && key === 'privacy_notice') {
          if (opts.noticeError) return Promise.resolve({ data: null, error: opts.noticeError });
          return Promise.resolve({ data: notice ? { value: notice } : null, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      },
    };
    return chain;
  };

  const client = {
    from: query,
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.rpc.push([name, args]);
      if (name === 'username_available') {
        const taken = (opts.takenUsernames ?? []).map((u) => u.toLowerCase());
        return Promise.resolve({
          data: !taken.includes(String(args?.p_username).toLowerCase()),
          error: null,
        });
      }
      if (name === 'save_account_details')
        return Promise.resolve({ data: null, error: opts.saveError ?? null });
      if (name === 'record_consent') {
        if (opts.consentError) return Promise.resolve({ data: null, error: opts.consentError });
        accepted.add(String(args?.p_notice_version));
        ageBand = args?.p_age_band as typeof ageBand;
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'session_status') {
        return Promise.resolve({ data: opts.sessionActive !== false, error: null });
      }
      if (name === 'consent_status') {
        const ok = notice ? accepted.has(notice.version) : false;
        return Promise.resolve({
          data: [
            {
              current_version: notice?.version ?? '',
              accepted: ok,
              age_band: ok ? ageBand : null,
              parent_confirmation_pending: ok && ageBand === 'under_16',
            },
          ],
          error: null,
        });
      }
      if (name === 'my_targets') {
        if (opts.targetsError) return Promise.resolve({ data: null, error: opts.targetsError });
        const rows = targets.flatMap((tg) => {
          const unit = units.find((u) => u.id === tg.unitId);
          return unit
            ? [
                {
                  unit_id: unit.id,
                  unit_position: unit.position,
                  names: unit.names,
                  daily_target: tg.target,
                  done_today: tg.done,
                },
              ]
            : [];
        });
        return Promise.resolve({ data: rows, error: null });
      }
      if (name === 'add_daily_target') {
        if (opts.addTargetError) return Promise.resolve({ data: null, error: opts.addTargetError });
        targets.push({ unitId: String(args?.p_unit_id), target: Number(args?.p_target), done: 0 });
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'my_streak') {
        if (opts.streakError) return Promise.resolve({ data: null, error: opts.streakError });
        return Promise.resolve({ data: streak, error: null });
      }
      if (name === 'my_units') {
        if (opts.myUnitsError) return Promise.resolve({ data: null, error: opts.myUnitsError });
        const level = args?.p_difficulty as 1 | 2 | 3 | undefined;
        const rows = units.map((u) => {
          const p = opts.progress?.[u.id];
          const counts = level ? (p?.levels?.[level] ?? { questions: 0, done: 0 }) : p;
          return {
            unit_id: u.id,
            unit_position: u.position,
            names: u.names,
            topics: p?.topics ?? [],
            questions: counts?.questions ?? 0,
            done: counts?.done ?? 0,
          };
        });
        return Promise.resolve({ data: rows, error: null });
      }
      if (name === 'start_model_paper') {
        if (opts.paperStartError)
          return Promise.resolve({ data: null, error: opts.paperStartError });
        return Promise.resolve({
          data: {
            set_id: String(args?.p_set_id),
            time_limit_seconds: 1440,
            seconds_left: opts.paperSecondsLeft ?? 1440,
            items: paperItems(),
            answers: [...paperSaved.entries()].map(([item_id, selected]) => ({
              item_id,
              selected,
            })),
          },
          error: null,
        });
      }
      if (name === 'save_paper_answer') {
        if (opts.paperSaveError) return Promise.resolve({ data: null, error: opts.paperSaveError });
        paperSaved.set(String(args?.p_item_id), Number(args?.p_selected));
        return Promise.resolve({
          data: { saved: true, seconds_left: opts.paperSecondsLeft ?? 1400 },
          error: null,
        });
      }
      if (name === 'get_model_paper_print') {
        if (opts.paperPrintError) {
          return Promise.resolve({ data: null, error: opts.paperPrintError });
        }
        return Promise.resolve({
          data: {
            number: 1,
            total: 3,
            minutes: 7,
            medium: 'ta',
            units: [{ unit_id: units[0]!.id, count: 3 }],
            items: paperItems().map((i) => ({
              position: i.position,
              stem: i.stem,
              options: i.options,
              diagram_path: i.diagram_path,
            })),
          },
          error: null,
        });
      }
      if (name === 'create_paper_share') {
        if (opts.paperShareError) {
          return Promise.resolve({ data: null, error: opts.paperShareError });
        }
        return Promise.resolve({
          data: { url: 'https://share.example.test/p/AbCdEfGhIjKlMnOpQr_-12' },
          error: null,
        });
      }
      if (name === 'finish_model_paper') {
        if (opts.paperFinishError) {
          return Promise.resolve({ data: null, error: opts.paperFinishError });
        }
        const items = paperItems().map((it) => {
          const selected = paperSaved.get(it.item_id) ?? null;
          return {
            item_id: it.item_id,
            position: it.position,
            unit_id: it.unit_id,
            selected,
            is_correct: selected === 2,
            correct_option: 2,
            explanation: { theory: `Why ${it.position}`, steps: ['Step one'] },
          };
        });
        const score = items.filter((i) => i.is_correct).length;
        return Promise.resolve({
          data: {
            set_id: String(args?.p_set_id),
            total: items.length,
            answered: items.filter((i) => i.selected !== null).length,
            score,
            time_taken_seconds: 600,
            time_limit_seconds: 1440,
            units: [{ unit_id: units[0]!.id, total: items.length, correct: score }],
            items,
          },
          error: null,
        });
      }
      if (name === 'create_model_paper') {
        if (opts.paperError) return Promise.resolve({ data: null, error: opts.paperError });
        const asked = (args?.p_units ?? []) as Array<{
          unit_id: string;
          count: number;
          difficulty: 1 | 2 | 3 | null;
        }>;
        const units = asked.map((u) => ({
          unit_id: u.unit_id,
          requested: u.count,
          served: Math.min(u.count, opts.paperBank?.[u.unit_id] ?? u.count),
          difficulty: u.difficulty,
        }));
        const total = units.reduce((sum, u) => sum + u.served, 0);
        if (total === 0) {
          return Promise.resolve({ data: null, error: { message: 'no_questions', code: 'P0002' } });
        }
        return Promise.resolve({
          data: {
            set_id: '30000000-0000-4000-8000-000000000009',
            number: 12,
            total,
            minutes: Math.round((total * 120) / 50),
            premium: false,
            units,
            first: {
              stem: 'ஒரு பந்து 20 m s⁻¹ வேகத்துடன் மேல்நோக்கி எறியப்படுகிறது. உயர் உயரம் யாது?',
              options: ['10 m', '20 m', '40 m', '2 m', '200 m'],
              diagram_path: null,
            },
          },
          error: null,
        });
      }
      if (name === 'get_practice_set') {
        if (opts.practiceError) return Promise.resolve({ data: null, error: opts.practiceError });
        const p = opts.progress?.[String(args?.p_unit_id)];
        const level = args?.p_difficulty as 1 | 2 | 3 | undefined;
        const available = level ? (p?.levels?.[level]?.questions ?? 0) : (p?.questions ?? 0);
        const size = Math.min(available, Number(args?.p_size ?? 10));
        if (size === 0) {
          return Promise.resolve({ data: null, error: { message: 'no_questions', code: 'P0002' } });
        }
        const items = Array.from({ length: size }, (_, i) => ({
          item_id: `20000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
          position: i + 1,
          stem: `கேள்வி ${i + 1}: ஒரு கம்பியின் தடை என்ன?`,
          options: ['1 Ω', '2 Ω', '3 Ω', '4 Ω', '5 Ω'],
          diagram_path: null as string | null,
          difficulty: level ?? 1,
          source: opts.source ?? 'ai_variant',
          ...(i === 0 ? opts.firstItem : {}),
        }));
        practiceAnswers.clear();
        return Promise.resolve({
          data: { set_id: '30000000-0000-4000-8000-000000000001', premium: false, items },
          error: null,
        });
      }
      if (name === 'report_error') {
        if (opts.reportError) return Promise.resolve({ data: null, error: opts.reportError });
        return Promise.resolve({
          data: {
            report_id: '40000000-0000-4000-8000-000000000001',
            already_reported: opts.alreadyReported ?? false,
          },
          error: null,
        });
      }
      if (name === 'play_purchase_context') {
        if (opts.purchaseContextError) {
          return Promise.resolve({ data: null, error: opts.purchaseContextError });
        }
        return Promise.resolve({
          data: {
            product_id: 'premium',
            base_plan_id: 'monthly',
            account_id: 'a'.repeat(64),
            premium: premiumNow,
          },
          error: null,
        });
      }
      if (name === 'my_plan') {
        if (opts.planError) return Promise.resolve({ data: null, error: opts.planError });
        const premium = premiumNow;
        return Promise.resolve({
          data: {
            premium,
            subscription: premium || subscriptionNow.status === 'on_hold' ? subscriptionNow : null,
            mcq_per_unit: premium ? null : 5,
            model_paper_limit: premium ? null : 1,
            model_paper_save: premium,
            photo_limit: premium ? 5 : 1,
            photo_period: premium ? 'day' : 'month',
            free: { mcq_per_unit: 5, model_paper: 1, photo: 1 },
            premium_photo: 5,
            price_monthly_lkr: opts.priceLkr ?? 1999,
            // 1 Jan 2027, 00:00 Sri Lanka time.
            resets_at: '2026-12-31T18:30:00+00:00',
            unit: null,
          },
          error: null,
        });
      }
      if (name === 'get_my_mistakes' || name === 'start_review_set') {
        if (opts.mistakes) return Promise.resolve(opts.mistakes(name, args));
        if (name === 'start_review_set')
          return Promise.resolve({ data: null, error: { message: 'no_due', code: 'P0002' } });
        return Promise.resolve({
          data: {
            today: '2027-01-01',
            learned_after: 3,
            set_size: 10,
            due: 0,
            waiting: 0,
            learned: 0,
            items: [],
            upcoming: [],
          },
          error: null,
        });
      }
      if (name === 'get_similar_question') {
        if (opts.similarError) return Promise.resolve({ data: null, error: opts.similarError });
        return Promise.resolve({
          data: {
            set_id: '30000000-0000-4000-8000-000000000002',
            premium: false,
            items: [
              {
                item_id: '20000000-0000-4000-8000-000000000099',
                position: 1,
                stem: 'ஒத்த கேள்வி: 8 V இல் 4 A ஓட்டம் எனின் தடை யாது?',
                options: ['1 Ω', '2 Ω', '3 Ω', '4 Ω', '5 Ω'],
                diagram_path: null,
                difficulty: 2,
                source: opts.source ?? 'ai_variant',
              },
            ],
          },
          error: null,
        });
      }
      if (name === 'get_explanation_audio') {
        if (opts.audioError) return Promise.resolve({ data: null, error: opts.audioError });
        return Promise.resolve({ data: { parts: opts.audioParts ?? AUDIO_PARTS }, error: null });
      }
      if (name === 'get_challenge') {
        if (opts.inviteError) return Promise.resolve({ data: null, error: opts.inviteError });
        return Promise.resolve({
          data: opts.invite ?? {
            status: 'open',
            app_name: 'Fizzix',
            download_url: 'https://play.google.com/store/apps/details?id=lk.fizzix.app',
            sender: 'Arjun',
            score: 8,
            total: 10,
            seconds: 134,
            unit: { en: 'Mechanics', ta: 'பொறிமுறை', si: 'යාන්ත්‍ර විද්‍යාව' },
            medium: 'ta',
            expires_at: '2027-01-06T09:24:00+00:00',
          },
          error: null,
        });
      }
      if (
        name === 'get_fizzle' ||
        name === 'start_fizzle' ||
        name === 'answer_fizzle' ||
        name === 'share_fizzle'
      ) {
        if (opts.fizzle) return Promise.resolve(opts.fizzle(name, args));
        const week = Array.from({ length: 7 }, (_, i) => ({
          day: `2026-12-2${i + 5}`,
          correct: null,
        }));
        return Promise.resolve({
          data: { state: 'none', day: '2026-12-31', seconds: 60, streak: 0, week },
          error: null,
        });
      }
      if (name === 'get_my_rank') {
        if (opts.rankError) return Promise.resolve({ data: null, error: opts.rankError });
        return Promise.resolve({ data: opts.rank ?? DEFAULT_RANK, error: null });
      }
      if (
        name === 'get_my_squad' ||
        name === 'create_squad' ||
        name === 'remove_squad_member' ||
        name === 'transfer_squad_captain' ||
        name === 'get_squad_invite' ||
        name === 'join_squad' ||
        name === 'leave_squad' ||
        name === 'get_squad_battles' ||
        name === 'create_squad_battle' ||
        name === 'play_squad_battle' ||
        name === 'get_squad_league' ||
        name === 'cheer_squad'
      ) {
        if (opts.squad) return Promise.resolve(opts.squad(name, args));
        if (name === 'get_squad_battles')
          return Promise.resolve({ data: { battles: [] }, error: null });
        if (name === 'get_squad_league')
          return Promise.resolve({
            data: {
              locale: 'ta',
              week_start: '2026-12-28',
              ends_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
              best_of: 10,
              rows: [],
              squad: null,
              last_week: [],
            },
            error: null,
          });
        if (name === 'get_squad_invite')
          return Promise.resolve({
            data: { status: 'unknown', app_name: 'Fizzix', download_url: null },
            error: null,
          });
        return Promise.resolve({ data: { squad: null, can_create: premiumNow }, error: null });
      }
      if (name === 'get_my_challenges') {
        if (opts.myChallengesError) {
          return Promise.resolve({ data: null, error: opts.myChallengesError });
        }
        return Promise.resolve({
          data: opts.myChallenges ?? { new_results: 0, challenges: [] },
          error: null,
        });
      }
      if (name === 'mark_challenge_results_seen') {
        return Promise.resolve({ data: { seen: true }, error: null });
      }
      if (name === 'create_challenge') {
        if (opts.challengeError) return Promise.resolve({ data: null, error: opts.challengeError });
        return Promise.resolve({
          data: {
            url: 'https://share.example.test/c/AbCdEfGhIjKlMnOpQr_-12',
            expires_at: '2027-01-06T09:24:00+00:00',
          },
          error: null,
        });
      }
      if (name === 'finish_practice_set') {
        if (opts.setResultPending) return new Promise(() => undefined);
        if (opts.setResultError) {
          return Promise.resolve({ data: null, error: opts.setResultError });
        }
        const key = opts.correctOption ?? 3;
        const answers = [...practiceAnswers.entries()].map(([item_id, selected]) => ({
          item_id,
          position: Number(item_id.slice(-12)),
          selected,
        }));
        const right = answers.filter((a) => a.selected === key).length;
        const pct = answers.length ? right / answers.length : 0;
        const speed = opts.setResultSpeedXp ?? 0;
        const total = right * 10 + speed;
        const xp = (opts.xpBefore ?? 0) + total;
        return Promise.resolve({
          data: {
            set_id: String(args?.p_set_id),
            correct: right,
            total: answers.length,
            seconds: opts.setResultSeconds ?? 134,
            stars: pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : pct >= 0.5 ? 1 : 0,
            xp: { correct: right * 10, speed, total },
            level: {
              level: 1 + Math.floor(xp / 200),
              level_xp: xp % 200,
              total_xp: xp,
              xp_per_level: 200,
            },
            wrong: answers
              .filter((a) => a.selected !== key)
              .sort((a, b) => a.position - b.position)
              .map((a) => ({
                item_id: a.item_id,
                position: a.position,
                selected_option: a.selected,
                correct_option: key,
                explanation: { theory: `காரணம் ${a.position}`, steps: ['படி 1'] },
              })),
          },
          error: null,
        });
      }
      if (name === 'submit_answer') {
        if (opts.answerError) return Promise.resolve({ data: null, error: opts.answerError });
        const correct = opts.correctOption ?? 3;
        practiceAnswers.set(String(args?.p_item_id), Number(args?.p_selected));
        return Promise.resolve({
          data: {
            is_correct: Number(args?.p_selected) === correct,
            correct_option: correct,
            explanation: opts.explanation ?? {
              theory: 'தடை = அழுத்த வித்தியாசம் ÷ ஓட்டம்.',
              formula: 'R = V / I',
              steps: ['V = 6 V, I = 2 A', 'R = 6 / 2 = 3 Ω'],
              wrong_options: {
                '1': 'V − I எனக் கழித்த பிழை.',
                '2': 'I ஐயே தடையாக எடுத்த பிழை.',
                '4': 'V + I ÷ 2 எனக் கணித்த பிழை.',
                '5': 'V − I ÷ 2 எனக் கணித்த பிழை.',
              },
              what_if: {
                '1': 'V = 2 V ஆக இருந்தால் (R = 2 / 2).',
                '2': 'V = 4 V ஆக இருந்தால் (R = 4 / 2).',
                '4': 'V = 8 V ஆக இருந்தால் (R = 8 / 2).',
                '5': 'V = 10 V ஆக இருந்தால் (R = 10 / 2).',
              },
            },
          },
          error: null,
        });
      }
      if (name === 'set_daily_target') {
        if (opts.setTargetError) return Promise.resolve({ data: null, error: opts.setTargetError });
        const tg = targets.find((x) => x.unitId === String(args?.p_unit_id));
        if (tg) tg.target = Number(args?.p_target);
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'remove_daily_target') {
        if (opts.removeTargetError)
          return Promise.resolve({ data: null, error: opts.removeTargetError });
        const i = targets.findIndex((x) => x.unitId === String(args?.p_unit_id));
        if (i >= 0) targets.splice(i, 1);
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'complete_account') {
        if (!opts.completeError) completed = true;
        return Promise.resolve({ data: null, error: opts.completeError ?? null });
      }
      return Promise.resolve({ data: null, error: null });
    },
    auth: {
      getSession: () =>
        opts.refreshRefused && signedIn
          ? Promise.resolve({
              data: { session: null },
              error: { name: 'AuthApiError', message: 'signed_in_elsewhere', status: 401 },
            })
          : Promise.resolve({
              data: { session: signedIn ? { user: { id: 'u1', phone: '94770000003' } } : null },
              error: null,
            }),
      verifyOtp: (args: { phone: string; token: string }) => {
        calls.verifyOtp.push(args);
        if (args.token !== '123456') {
          return Promise.resolve({
            data: { session: null },
            error: { name: 'AuthApiError', code: 'otp_expired', status: 403 },
          });
        }
        signedIn = true;
        return Promise.resolve({ data: { session: { user: { id: 'u1' } } }, error: null });
      },
      signOut: (args: unknown) => {
        calls.signOut.push(args);
        if (opts.signOutError) {
          return Promise.resolve({ error: { name: 'AuthRetryableFetchError', status: 0 } });
        }
        signedIn = false;
        return Promise.resolve({ error: null });
      },
      setSession: (args: unknown) => {
        calls.setSession.push(args);
        signedIn = true;
        return Promise.resolve({ data: {}, error: null });
      },
    },
    storage: {
      from: (bucket: string) => ({
        createSignedUrls: (paths: string[], seconds: number) => {
          calls.signedUrls.push([bucket, paths, seconds]);
          if (opts.signError) return Promise.resolve({ data: null, error: opts.signError });
          return Promise.resolve({
            data: paths.map((path) => ({
              path,
              signedUrl: `https://storage.test/${bucket}/${path}?token=t`,
              error: null,
            })),
            error: null,
          });
        },
      }),
    },
    functions: {
      invoke: (name: string, options?: { body?: unknown }) => {
        calls.functions.push([name, options?.body]);
        const fail = (code: string, status = 400) =>
          Promise.resolve({
            data: null,
            error: {
              name: 'FunctionsHttpError',
              context: { status, json: () => Promise.resolve({ error: { code } }) },
            },
          });
        if (name === 'set-password') {
          if (opts.passwordErrorCode) return fail(opts.passwordErrorCode);
          return Promise.resolve({
            data: { access_token: 'at1', refresh_token: 'rt1', expires_in: 3600, expires_at: 2 },
            error: null,
          });
        }
        if (name === 'reset-request') {
          if (opts.resetRequestErrorCode) return fail(opts.resetRequestErrorCode);
          return Promise.resolve({ data: { ok: true }, error: null });
        }
        if (name === 'reset-password') {
          if (opts.resetPasswordErrorCode) return fail(opts.resetPasswordErrorCode);
          return Promise.resolve({ data: { ok: true }, error: null });
        }
        if (name === 'change-password') {
          if (opts.changePasswordErrorCode) return fail(opts.changePasswordErrorCode);
          return Promise.resolve({
            data: { access_token: 'at2', refresh_token: 'rt2', expires_in: 3600, expires_at: 2 },
            error: null,
          });
        }
        if (name === 'delete-account') {
          if (opts.deleteAccountErrorCode === 'network') {
            return Promise.resolve({ data: null, error: { name: 'FunctionsFetchError' } });
          }
          if (opts.deleteAccountErrorCode) return fail(opts.deleteAccountErrorCode);
          completed = false;
          return Promise.resolve({ data: { ok: true }, error: null });
        }
        if (name === 'verify-purchase') {
          if (opts.verifyErrorCode === 'network') {
            return Promise.resolve({ data: null, error: { name: 'FunctionsFetchError' } });
          }
          if (opts.verifyErrorCode) return fail(opts.verifyErrorCode, 409);
          premiumNow = true;
          if (opts.verifiedSubscription) subscriptionNow = opts.verifiedSubscription;
          return Promise.resolve({
            data: { premium: true, status: 'active', period_end: '2027-01-08T10:00:00.000Z' },
            error: null,
          });
        }
        if (name === 'login') {
          if (opts.loginErrorCode === 'network') {
            return Promise.resolve({ data: null, error: { name: 'FunctionsFetchError' } });
          }
          if (opts.loginErrorCode) return fail(opts.loginErrorCode, 401);
          return Promise.resolve({
            data: { access_token: 'at', refresh_token: 'rt', expires_in: 3600, expires_at: 1 },
            error: null,
          });
        }
        return fail('internal', 500);
      },
    },
  };
  mockedGetSupabase.mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);
  return {
    calls,
    /** The fake client itself, for tests that need to slow or spy on one call. */
    client,
    /** ST-12: the streak changes (e.g. today's 5th MCQ was answered elsewhere). */
    setStreak(value: number) {
      streak = value;
    },
    /** ST-09: the student answered MCQs elsewhere; today's count for a unit changes. */
    setDone(unitId: string, done: number) {
      const target = targets.find((tg) => tg.unitId === unitId);
      if (target) target.done = done;
    },
    /** AD-03: e.g. the internet comes back (signError cleared) before "Try again". */
    setSignError(error: FakeError | undefined) {
      opts.signError = error;
    },
    /** Simulates the admin publishing a new notice version. */
    publishNotice(version: string) {
      notice = { version, url: notice?.url ?? NOTICE.url };
    },
  };
}
