'use client';

import type { ReviewReason } from '@fizzix/shared';

export type QueueFilters = { reason: ReviewReason | ''; medium: 'ta' | 'si' | ''; year: string };

export const NO_FILTERS: QueueFilters = { reason: '', medium: '', year: '' };
const KEY = 'review-queue-filters';

/** The queue's filters live for the browser tab, so "next question" stays inside them. */
export function saveFilters(filters: QueueFilters) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(filters));
  } catch {
    // Private mode or storage full: next question falls back to the whole queue.
  }
}

export function loadFilters(): QueueFilters {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? { ...NO_FILTERS, ...(JSON.parse(raw) as Partial<QueueFilters>) } : NO_FILTERS;
  } catch {
    return NO_FILTERS;
  }
}

export function filterArgs(filters: QueueFilters) {
  return {
    p_reason: filters.reason || null,
    p_medium: filters.medium || null,
    p_year: filters.year ? Number(filters.year) : null,
  };
}
