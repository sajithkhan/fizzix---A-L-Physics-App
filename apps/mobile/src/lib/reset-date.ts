import type { TFunction } from 'i18next';
import { colomboDay, nextFreeReset } from '@fizzix/shared';

const MONTHS = [
  'dates.months.0',
  'dates.months.1',
  'dates.months.2',
  'dates.months.3',
  'dates.months.4',
  'dates.months.5',
  'dates.months.6',
  'dates.months.7',
  'dates.months.8',
  'dates.months.9',
  'dates.months.10',
  'dates.months.11',
] as const;

/** A moment as the student reads the day in Sri Lanka: "1 Jan". */
export function dayLabel(t: TFunction, at: Date): string {
  const { day, month } = colomboDay(at);
  return t('dates.dayMonth', { day, month: t(MONTHS[month] ?? MONTHS[0]) });
}

/**
 * ST-43 · when free allowances renew: the 1st of next month, 00:00 Sri Lanka time (the
 * server decides; this only shows it).
 */
export function freeResetLabel(t: TFunction, now?: Date): string {
  return dayLabel(t, nextFreeReset(now));
}
