'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clockTime,
  optionText,
  type ChallengePlay,
  type ChallengePlayResult,
} from '@fizzix/shared';
import { en } from '@/i18n/en';
import { supabase } from '@/lib/supabase';
import {
  finishPlay,
  playStorageKey,
  saveAnswer,
  signPictures,
  startPlay,
  whatsappShareUrl,
  type PlayError,
} from '@/lib/challenge-play';

type Phase =
  | { name: 'resuming' }
  | { name: 'nickname'; error: PlayError | null; busy: boolean }
  | { name: 'playing'; play: ChallengePlay }
  | { name: 'finishing' }
  | { name: 'done'; result: ChallengePlayResult; timeUp: boolean }
  | { name: 'failed'; error: PlayError };

const bigButton =
  'inline-flex min-h-12 w-full items-center justify-center rounded-lg px-5 py-2 text-center text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60';

/**
 * GU-02 · the browser play: nickname → the questions one by one with the server's timer →
 * my score and time. Built for phones first: one column, big tap targets, a sticky timer bar
 * and a sticky Back / Next bar within thumb reach. The browser keeps only its play token, so a
 * reload resumes the same play and clock. Answers are saved as they are tapped and never
 * marked here; the server counts the score when the play ends.
 */
export function ChallengePlayer(props: {
  token: string;
  appName: string;
  downloadUrl: string | null;
  sender: string | null;
  total: number;
}) {
  const { token } = props;
  const [phase, setPhase] = useState<Phase>({ name: 'resuming' });
  const [nick, setNick] = useState('');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const deadline = useRef(0);
  const finishing = useRef(false);

  const playing = phase.name === 'playing' ? phase.play : null;

  const end = useCallback(async (playToken: string, timeUp: boolean) => {
    if (finishing.current) return;
    finishing.current = true;
    setConfirming(false);
    setPhase({ name: 'finishing' });
    const res = await finishPlay(supabase(), playToken);
    finishing.current = false;
    setPhase(
      res.ok ? { name: 'done', result: res.value, timeUp } : { name: 'failed', error: res.error },
    );
  }, []);

  const enter = useCallback(
    (play: ChallengePlay) => {
      window.localStorage.setItem(playStorageKey(token), play.play_token);
      if (play.finished) {
        void end(play.play_token, false);
        return;
      }
      setAnswers(Object.fromEntries(play.answers.map((a) => [a.position, a.selected])));
      const firstBlank = play.items.findIndex(
        (item) => !play.answers.some((a) => a.position === item.position),
      );
      setIndex(firstBlank === -1 ? 0 : firstBlank);
      deadline.current = Date.now() + play.seconds_left * 1000;
      setSecondsLeft(play.seconds_left);
      setPhase({ name: 'playing', play });
      void signPictures(supabase(), play).then(setPictures);
    },
    [token, end],
  );

  // A reload resumes this browser's play (its token is the only key to it).
  useEffect(() => {
    const saved = window.localStorage.getItem(playStorageKey(token));
    if (!saved) {
      setPhase({ name: 'nickname', error: null, busy: false });
      return;
    }
    void startPlay(supabase(), token, '', saved).then((res) => {
      if (res.ok) enter(res.value);
      else {
        window.localStorage.removeItem(playStorageKey(token));
        setPhase({
          name: 'nickname',
          error: res.error === 'invalid_nickname' ? null : res.error,
          busy: false,
        });
      }
    });
  }, [token, enter]);

  // The countdown shows the server's time; at zero the server ends the play.
  useEffect(() => {
    if (!playing) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) void end(playing.play_token, true);
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [playing, end]);

  const begin = async (e: FormEvent) => {
    e.preventDefault();
    setPhase({ name: 'nickname', error: null, busy: true });
    const res = await startPlay(supabase(), token, nick, null);
    if (res.ok) enter(res.value);
    else setPhase({ name: 'nickname', error: res.error, busy: false });
  };

  const pick = async (position: number, option: number) => {
    if (!playing || saving !== null) return;
    const before = answers[position];
    setAnswers((a) => ({ ...a, [position]: option }));
    setSaving(position);
    setSaveFailed(false);
    const res = await saveAnswer(supabase(), playing.play_token, position, option);
    setSaving(null);
    if (res.ok) {
      deadline.current = Date.now() + res.value * 1000;
      return;
    }
    setAnswers((a) => {
      const next = { ...a };
      if (before === undefined) delete next[position];
      else next[position] = before;
      return next;
    });
    if (res.error === 'time_up' || res.error === 'play_finished') {
      void end(playing.play_token, true);
    } else setSaveFailed(true);
  };

  if (phase.name === 'resuming' || phase.name === 'finishing') {
    return (
      <Main>
        <p
          data-testid={phase.name === 'finishing' ? 'play-finishing' : 'play-loading'}
          role="status"
          className="py-16 text-center text-slate-600 system-dark:text-slate-300"
        >
          {phase.name === 'finishing' ? en.play.finishing : en.loading}
        </p>
      </Main>
    );
  }

  if (phase.name === 'failed') {
    return (
      <Main>
        <p data-testid="play-error" role="alert" className="py-8 text-center">
          {en.play.errors[phase.error]}
        </p>
        <button
          type="button"
          className={`${bigButton} bg-brand text-white focus-visible:ring-brand`}
          onClick={() => window.location.reload()}
        >
          {en.retry}
        </button>
      </Main>
    );
  }

  if (phase.name === 'nickname') {
    return (
      <Main>
        <form onSubmit={(e) => void begin(e)} className="flex flex-col gap-4" noValidate>
          <div className="rounded-xl bg-brand p-5 text-center text-white">
            <p className="text-sm opacity-90">{en.challenge.invited(props.sender)}</p>
            <h1 className="mt-1 text-xl font-bold">{en.play.nicknameTitle}</h1>
            <p className="mt-1 text-sm opacity-90">{en.play.nicknameHint}</p>
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{en.play.nicknameLabel}</span>
            <input
              data-testid="play-nickname"
              value={nick}
              onChange={(e) => setNick(e.target.value)}
              maxLength={20}
              autoComplete="nickname"
              autoCapitalize="words"
              enterKeyHint="go"
              aria-invalid={phase.error === 'invalid_nickname'}
              aria-describedby={phase.error ? 'play-nickname-error' : undefined}
              className="h-12 rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-900 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand system-dark:border-slate-700 system-dark:bg-slate-900 system-dark:text-slate-100"
            />
          </label>
          {phase.error ? (
            <p
              id="play-nickname-error"
              data-testid="play-nickname-error"
              role="alert"
              className="text-sm text-red-700 system-dark:text-red-300"
            >
              {en.play.errors[phase.error]}
            </p>
          ) : null}
          <button
            data-testid="play-start"
            type="submit"
            disabled={phase.busy || nick.trim() === ''}
            className={`${bigButton} bg-brand text-white focus-visible:ring-brand`}
          >
            {phase.busy ? en.play.starting : en.play.start}
          </button>
          <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-slate-600 system-dark:text-slate-300">
            {en.challenge.rules(props.total).map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </form>
      </Main>
    );
  }

  if (phase.name === 'done') {
    const { result } = phase;
    const sender = result.sender ?? en.play.resultFriend;
    const url = `${window.location.origin}/c/${token}`;
    const myClock = clockTime(result.seconds);
    const title =
      result.outcome === 'won'
        ? en.play.resultTitle.won(result.nickname)
        : result.outcome === 'lost'
          ? en.play.resultTitle.lost(sender)
          : en.play.resultTitle.draw();
    return (
      <Main>
        <section data-testid="play-result" className="flex flex-col gap-4">
          {phase.timeUp ? (
            <p
              data-testid="play-time-up"
              role="status"
              className="rounded-lg bg-amber-100 p-3 text-center text-sm font-semibold text-amber-900 system-dark:bg-amber-900/40 system-dark:text-amber-100"
            >
              {en.play.timeUp}
            </p>
          ) : null}

          {/* Both scores and who won, as the server worked it out. */}
          <div className="rounded-xl bg-brand p-5 text-center text-white">
            <h1 data-testid="play-outcome" className="text-xl font-bold">
              {result.outcome === 'won' ? '🏆 ' : ''}
              {title}
            </h1>
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <Side
                testId="play-score"
                who={en.play.resultYou}
                name={result.nickname}
                score={result.score}
                total={result.total}
                seconds={result.seconds}
                winner={result.outcome === 'won'}
              />
              <span aria-hidden className="text-lg font-bold opacity-80">
                {en.play.resultVs}
              </span>
              <Side
                testId="play-sender-score"
                who={sender}
                name={sender}
                score={result.sender_score}
                total={result.total}
                seconds={result.sender_seconds}
                winner={result.outcome === 'lost'}
              />
            </div>
            <p className="mt-3 text-xs opacity-90">{en.play.resultRule}</p>
          </div>

          {/* Answers stay locked here; the app unlocks them. */}
          <div
            data-testid="play-locked"
            className="rounded-xl border border-slate-200 bg-white p-4 system-dark:border-slate-800 system-dark:bg-slate-900"
          >
            <p className="flex items-center gap-2 font-bold">
              <span aria-hidden>🔒</span>
              {en.play.lockedTitle}
            </p>
            <p className="mt-1 text-sm text-slate-600 system-dark:text-slate-300">
              {en.play.lockedBody(result.total)}
            </p>
            {props.downloadUrl ? (
              <a
                data-testid="play-get-app"
                href={props.downloadUrl}
                rel="noopener noreferrer"
                className={`${bigButton} mt-3 bg-brand text-white focus-visible:ring-brand`}
              >
                {en.play.unlock}
              </a>
            ) : null}
          </div>

          <a
            data-testid="play-share-result"
            href={whatsappShareUrl(
              en.play.shareResultText({
                score: result.score,
                total: result.total,
                clock: myClock,
                sender,
                app: props.appName,
                outcome: result.outcome,
                url,
              }),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={`${bigButton} bg-[#1f7a4d] text-white focus-visible:ring-[#1f7a4d]`}
          >
            {en.play.shareResult}
          </a>
          <a
            data-testid="play-share-challenge"
            href={whatsappShareUrl(
              en.play.shareChallengeText({
                score: result.score,
                total: result.total,
                clock: myClock,
                url,
              }),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={`${bigButton} border-2 border-[#1f7a4d] text-[#1f7a4d] focus-visible:ring-[#1f7a4d] system-dark:border-emerald-400 system-dark:text-emerald-300`}
          >
            {en.play.shareChallenge}
          </a>
        </section>
      </Main>
    );
  }

  const play = phase.play;
  const item = play.items[index]!;
  const total = play.items.length;
  const isLast = index === total - 1;
  const blank = play.items.filter((i) => answers[i.position] === undefined).length;
  const low = secondsLeft <= 60;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      {/* Sticky top: where I am and the server's time left. */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 px-4 pb-2 pt-3 backdrop-blur system-dark:border-slate-800 system-dark:bg-slate-950/95">
        <div className="flex items-center justify-between gap-3">
          <p data-testid="play-count" className="text-base font-bold">
            {en.play.count(index + 1, total)}
          </p>
          <p
            data-testid="play-timer"
            role="timer"
            aria-label={en.play.timerLabel(clockTime(secondsLeft))}
            className={`rounded-full px-3 py-1 font-mono text-base font-bold tabular-nums ${low ? 'bg-red-100 text-red-800 system-dark:bg-red-900/50 system-dark:text-red-100' : 'bg-white text-slate-900 ring-1 ring-slate-200 system-dark:bg-slate-900 system-dark:text-slate-100 system-dark:ring-slate-700'}`}
          >
            ⏱ {clockTime(secondsLeft)}
          </p>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={index + 1}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 system-dark:bg-slate-800"
        >
          <div
            className="h-full rounded-full bg-brand"
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 py-4" lang={play.medium}>
        <h1 className="sr-only" lang="en">
          {en.play.questionLabel(index + 1, total)}
        </h1>
        <p data-testid="play-stem" className="text-[17px] leading-8">
          {item.stem}
        </p>
        {item.diagram_path ? (
          <Picture
            src={pictures[item.diagram_path]}
            alt={en.play.diagram(item.position)}
            className="max-h-64"
          />
        ) : null}

        <div role="radiogroup" aria-label={en.play.options} className="flex flex-col gap-2.5">
          {item.options.map((option, i) => {
            const n = i + 1;
            const chosen = answers[item.position] === n;
            const text = optionText(option);
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={chosen}
                aria-label={
                  text !== null
                    ? `${en.play.optionLabel(n)}: ${text}`
                    : en.play.optionPicture(item.position, n)
                }
                data-testid={`play-option-${n}`}
                disabled={saving !== null}
                onClick={() => void pick(item.position, n)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  chosen
                    ? 'border-brand bg-blue-50 system-dark:bg-blue-950/60'
                    : 'border-slate-200 bg-white active:bg-slate-100 system-dark:border-slate-700 system-dark:bg-slate-900 system-dark:active:bg-slate-800'
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    chosen
                      ? 'bg-brand text-white'
                      : 'bg-slate-100 text-slate-700 system-dark:bg-slate-800 system-dark:text-slate-200'
                  }`}
                >
                  {n}
                </span>
                {text !== null ? (
                  <span className="flex-1">{text}</span>
                ) : (
                  <Picture
                    src={typeof option === 'string' ? undefined : pictures[option.image]}
                    alt=""
                    className="max-h-28"
                  />
                )}
              </button>
            );
          })}
        </div>

        <p aria-live="polite" className="min-h-5 text-sm" lang="en">
          {saveFailed ? (
            <span data-testid="play-save-failed" className="text-red-700 system-dark:text-red-300">
              {en.play.saveFailed}
            </span>
          ) : saving !== null ? (
            <span className="text-slate-500">{en.play.saving}</span>
          ) : null}
        </p>

        <nav aria-label={en.play.map} lang="en">
          <p className="mb-2 text-sm font-semibold text-slate-600 system-dark:text-slate-300">
            {en.play.map}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {play.items.map((q, i) => {
              const done = answers[q.position] !== undefined;
              return (
                <button
                  key={q.position}
                  type="button"
                  data-testid={`play-map-${q.position}`}
                  aria-label={en.play.mapButton(q.position, done)}
                  aria-current={i === index ? 'step' : undefined}
                  onClick={() => setIndex(i)}
                  className={`h-11 rounded-lg text-sm font-bold ${
                    i === index
                      ? 'ring-2 ring-brand ring-offset-1 system-dark:ring-offset-slate-950'
                      : ''
                  } ${done ? 'bg-brand text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 system-dark:bg-slate-900 system-dark:text-slate-200 system-dark:ring-slate-700'}`}
                >
                  {q.position}
                </button>
              );
            })}
          </div>
        </nav>
      </main>

      {/* Sticky bottom: Back / Next within thumb reach. */}
      <footer
        className="sticky bottom-0 z-10 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur system-dark:border-slate-800 system-dark:bg-slate-950/95"
        lang="en"
      >
        <div className="flex gap-3">
          <button
            type="button"
            data-testid="play-prev"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className={`${bigButton} border-2 border-slate-300 bg-white text-slate-800 focus-visible:ring-brand system-dark:border-slate-700 system-dark:bg-slate-900 system-dark:text-slate-100`}
          >
            {en.play.prev}
          </button>
          {isLast ? (
            <button
              type="button"
              data-testid="play-finish"
              onClick={() => setConfirming(true)}
              className={`${bigButton} bg-brand text-white focus-visible:ring-brand`}
            >
              {en.play.finish}
            </button>
          ) : (
            <button
              type="button"
              data-testid="play-next"
              onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
              className={`${bigButton} bg-brand text-white focus-visible:ring-brand`}
            >
              {en.play.next}
            </button>
          )}
        </div>
      </footer>

      {confirming ? (
        <div
          className="fixed inset-0 z-20 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          lang="en"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="play-confirm-title"
            data-testid="play-confirm"
            className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-xl system-dark:bg-slate-900 system-dark:text-slate-100"
          >
            <h2 id="play-confirm-title" className="text-lg font-bold">
              {en.play.confirmTitle}
            </h2>
            <p className="mt-2 text-slate-600 system-dark:text-slate-300">
              {en.play.confirmBody(blank)}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                data-testid="play-confirm-cancel"
                onClick={() => setConfirming(false)}
                className={`${bigButton} border-2 border-slate-300 text-slate-800 focus-visible:ring-brand system-dark:border-slate-700 system-dark:text-slate-100`}
              >
                {en.play.confirmCancel}
              </button>
              <button
                type="button"
                data-testid="play-confirm-ok"
                onClick={() => void end(play.play_token, false)}
                className={`${bigButton} bg-brand text-white focus-visible:ring-brand`}
              >
                {en.play.confirmOk}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Side(props: {
  testId: string;
  who: string;
  name: string;
  score: number;
  total: number;
  seconds: number;
  winner: boolean;
}) {
  const clock = clockTime(props.seconds);
  return (
    <div
      data-testid={props.testId}
      aria-label={en.play.resultScoreLabel(props.name, props.score, props.total, clock)}
      className={`rounded-lg px-2 py-3 ${props.winner ? 'bg-white/20 ring-2 ring-white' : ''}`}
    >
      <p className="truncate text-sm opacity-90">
        {props.winner ? '🏆 ' : ''}
        {props.who}
      </p>
      <p className="text-3xl font-extrabold tabular-nums">
        {en.play.resultScore(props.score, props.total)}
      </p>
      <p className="text-sm tabular-nums opacity-90">{en.play.resultTime(clock)}</p>
    </div>
  );
}

function Main({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-5">
      {children}
    </main>
  );
}

function Picture({
  src,
  alt,
  className,
}: {
  src: string | undefined;
  alt: string;
  className: string;
}) {
  if (!src) {
    return (
      <span
        className="inline-block rounded border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500"
        lang="en"
      >
        {en.play.pictureMissing}
      </span>
    );
  }
  // Signed Supabase Storage links: plain <img>, no image optimiser in between.
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt={alt}
      className={`${className} w-auto max-w-full rounded bg-white object-contain`}
    />
  );
}
