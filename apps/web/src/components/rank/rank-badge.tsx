import type { RankBadge as Badge } from '@fizzix/shared';
import { en } from '@/i18n/en';

/** ST-63 · a rank on a card: a coloured shield mark and the rank's name. */
export function RankBadge({ rank, testId }: { rank: Badge | null; testId: string }) {
  if (!rank) return null;
  return (
    <span
      data-testid={testId}
      aria-label={en.rank.label(rank.name)}
      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-bold"
    >
      <svg width="14" height="16" viewBox="0 0 84 96" aria-hidden>
        <path d="M42 4l34 12v28c0 24-16 40-34 48C24 84 8 68 8 44V16z" fill={rank.colour} />
      </svg>
      {rank.name}
    </span>
  );
}
