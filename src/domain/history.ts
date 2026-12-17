import { addDays, startOfDay } from 'date-fns';

import { periodRange } from './stats';
import type { Article, Entry, Job, Millis, Range } from './types';

export type HistoryKind = 'all' | 'order' | 'rework' | 'support';
export type HistoryStatus = 'all' | 'open' | 'done';
export type HistoryPeriod = 'all' | 'today' | 'week' | 'month';

/** Filter im Verlauf */
export interface HistoryFilter {
  /** Suche in Auftragsnummer, Artikelnummer, Benennung, Notiz und Nacharbeitsgrund */
  query: string;
  kind: HistoryKind;
  status: HistoryStatus;
  period: HistoryPeriod;
}

export const EMPTY_HISTORY_FILTER: HistoryFilter = { query: '', kind: 'all', status: 'all', period: 'all' };

/** Anzahl aktiver Filter (ohne Suche) */
export function activeFilterCount(f: HistoryFilter): number {
  return [f.kind !== 'all', f.status !== 'all', f.period !== 'all'].filter(Boolean).length;
}

export function isFiltered(f: HistoryFilter): boolean {
  return f.query.trim() !== '' || activeFilterCount(f) > 0;
}

/** Zeitraum eines Filters (null = alle) */
export function historyRange(period: HistoryPeriod, now: Millis): Range | null {
  if (period === 'all') return null;
  if (period === 'today') {
    const start = startOfDay(now).getTime();
    return { start, end: addDays(start, 1).getTime() };
  }
  return periodRange(period, now);
}

/**
 * Passt ein Auftrag zum Filter? Zeitraum: Der Auftrag hat dort Arbeitszeit (ohne Abschnitte: Startzeit im Zeitraum).
 * Die Suche findet Nacharbeit auch über Nummer und Artikel ihres Auftrags.
 */
export function matchesHistory(
  job: Job,
  entries: Entry[],
  article: Pick<Article, 'number' | 'name'> | null | undefined,
  filter: HistoryFilter,
  now: Millis,
  parent?: { job: Job; article?: Pick<Article, 'number' | 'name'> | null },
): boolean {
  if (filter.kind !== 'all' && job.kind !== filter.kind) return false;
  if (filter.status === 'open' && job.status === 'done') return false;
  if (filter.status === 'done' && job.status !== 'done') return false;
  const range = historyRange(filter.period, now);
  if (range) {
    const live = entries.filter((e) => !e.deletedAt);
    const inRange = live.length
      ? live.some((e) => e.startAt < range.end && (e.endAt ?? now) > range.start)
      : job.startedAt >= range.start && job.startedAt < range.end;
    if (!inRange) return false;
  }
  const q = filter.query.trim().toLowerCase();
  if (!q) return true;
  const fields = [job.orderNo, job.note, job.reworkReason, article?.number, article?.name, parent?.job.orderNo, parent?.article?.number, parent?.article?.name];
  return fields.some((s) => !!s && s.toLowerCase().includes(q));
}
