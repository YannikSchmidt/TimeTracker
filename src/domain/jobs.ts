import { SECTION_SHORT } from './flows';
import { effectiveEnd } from './time';
import type { Article, Entry, Job, Millis, Segment } from './types';

/** Abschnitte gruppiert nach Auftrag (gelöschte ausgelassen). */
export function entriesByJob(entries: Entry[]): Map<string, Entry[]> {
  const map = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.deletedAt) continue;
    const list = map.get(e.jobId) ?? [];
    list.push(e);
    map.set(e.jobId, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.startAt - b.startAt);
  return map;
}

/** Abschnitte mit den Feldern ihres Auftrags – Grundlage aller Statistiken. */
export function segmentsWithJob(entries: Entry[], jobs: Job[]): Segment[] {
  const byId = new Map(jobs.filter((j) => !j.deletedAt).map((j) => [j.id, j]));
  const out: Segment[] = [];
  for (const e of entries) {
    const job = byId.get(e.jobId);
    if (!job || e.deletedAt) continue;
    out.push({
      ...e,
      kind: job.kind,
      articleId: job.articleId,
      orderNo: job.orderNo,
      quantity: job.quantity,
      note: job.note,
      valueIds: job.valueIds,
      jobStartedAt: job.startedAt,
    });
  }
  return out;
}

export interface JobTimes {
  /** Arbeitszeit: Summe der Abschnitte (Timer lief) */
  workMs: Millis;
  /** Gesamtzeit: erster Start bis Abschluss (bzw. jetzt) */
  totalMs: Millis;
  /** Gesamtzeit minus Arbeitszeit */
  pausedMs: Millis;
  firstStart: Millis;
  /** Beginn des laufenden Abschnitts, sonst null */
  runningSince: Millis | null;
}

export function jobTimes(job: Job, entries: Entry[], now: Millis): JobTimes {
  const own = entries.filter((e) => e.jobId === job.id && !e.deletedAt);
  const workMs = own.reduce((sum, e) => sum + Math.max(0, effectiveEnd(e, now) - e.startAt), 0);
  const firstStart = own.length > 0 ? Math.min(...own.map((e) => e.startAt)) : job.startedAt;
  const lastEnd = job.finishedAt ?? (own.length > 0 ? Math.max(...own.map((e) => effectiveEnd(e, now))) : now);
  const end = job.status === 'done' ? lastEnd : now;
  const totalMs = Math.max(workMs, end - firstStart);
  const running = own.find((e) => e.endAt === null);
  return { workMs, totalMs, pausedMs: totalMs - workMs, firstStart, runningSince: running?.startAt ?? null };
}

export interface ReworkInfo {
  job: Job;
  workMs: Millis;
}

/** Nacharbeiten eines Auftrags mit ihrer Arbeitszeit. */
export function reworkOf(jobId: string, jobs: Job[], entries: Entry[], now: Millis): ReworkInfo[] {
  return jobs
    .filter((j) => j.kind === 'rework' && j.parentJobId === jobId && !j.deletedAt)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((job) => ({ job, workMs: jobTimes(job, entries, now).workMs }));
}

/** Kurztitel eines Auftrags ohne Artikel (z.B. für Texte, in denen der Artikel schon steht). */
export function jobTitle(job: Pick<Job, 'orderNo' | 'kind'>): string {
  if (job.kind === 'rework') return job.orderNo ? `Nacharbeit · Auftrag ${job.orderNo}` : 'Nacharbeit';
  if (job.kind === 'support') return 'Hilfsarbeit';
  return job.orderNo ? `Auftrag ${job.orderNo}` : 'Ohne Auftragsnummer';
}

/**
 * Name eines Timers: Auftragsnummer und Benennung des Artikels, z.B. „A-2026-0815 · Halter links“.
 * Ohne Benennung wird die Artikelnummer genommen; Nacharbeit bekommt „Nacharbeit · “ davor.
 */
export function jobName(
  job: Pick<Job, 'orderNo' | 'kind'> & { section?: Job['section']; note?: string },
  article?: Pick<Article, 'number' | 'name'> | null,
): string {
  // Hilfsarbeit: „Hilfsarbeit · Montage Linie 2 unterstützt“ (erste Zeile der Notiz)
  if (job.kind === 'support') return ['Hilfsarbeit', job.note?.split('\n')[0].trim().slice(0, 40)].filter(Boolean).join(' · ');
  const articlePart = article ? article.name.trim() || article.number : '';
  const sectionPart = job.kind === 'order' && job.section ? SECTION_SHORT[job.section] : '';
  const parts = [job.orderNo, articlePart, sectionPart].filter((s): s is string => !!s);
  if (job.kind === 'rework') return ['Nacharbeit', ...parts].join(' · ');
  return parts.length ? parts.join(' · ') : 'Ohne Auftragsnummer';
}

/** Höchster Personenzähler in den Abschnitten eines Auftrags (fehlt = 1). */
export function maxWorkers(entries: Entry[]): number {
  return entries.filter((e) => !e.deletedAt).reduce((m, e) => Math.max(m, e.workers ?? 1), 1);
}

/**
 * Zeiten der k-ten Person (k ≥ 2) bei einem Timer mit Personenzähler: die abgeschlossenen Abschnitte, in denen
 * mindestens k Personen eingetragen waren – genau diese Zeit hat die k-te Person mitgearbeitet.
 */
export function personSegments(entries: Entry[], k: number): { startAt: Millis; endAt: Millis; step: string | null }[] {
  return entries
    .filter((e) => !e.deletedAt && e.endAt !== null && (e.workers ?? 1) >= k)
    .sort((a, b) => a.startAt - b.startAt)
    .map((e) => ({ startAt: e.startAt, endAt: e.endAt!, step: e.step ?? null }));
}

/** Lücke zwischen Abschnitten, die noch als „ohne Pause“ gilt (Schrittwechsel, Personenzähler). */
const CONTIGUOUS_GAP_MS = 2000;

/**
 * Beginn des aktuellen durchgehenden Laufs: vom laufenden Abschnitt rückwärts über lückenlos anschließende
 * Abschnitte (Schrittwechsel und Personenzähler erzeugen neue Abschnitte ohne Pause). null = läuft nicht.
 */
export function runningSince(entries: Entry[], now: Millis = Date.now()): Millis | null {
  const own = entries.filter((e) => !e.deletedAt).sort((a, b) => a.startAt - b.startAt);
  const last = own[own.length - 1];
  if (!last || last.endAt !== null || last.startAt > now) return null;
  let since = last.startAt;
  for (let i = own.length - 2; i >= 0; i--) {
    const end = own[i].endAt;
    if (end === null || since - end > CONTIGUOUS_GAP_MS) break;
    since = Math.min(since, own[i].startAt);
  }
  return since;
}

/** Prüft eine „Aufgehört um“-Zeit für `pauseAt`; liefert eine Fehlermeldung oder null. */
export function pauseAtError(entries: Entry[], at: Millis, now: Millis): string | null {
  const since = runningSince(entries, now);
  if (since === null) return 'Der Auftrag läuft nicht.';
  if (at <= since) return 'Die Uhrzeit liegt vor dem Beginn ohne Pause.';
  if (at >= now) return 'Die Uhrzeit liegt in der Zukunft.';
  return null;
}

/** Nach so langer Laufzeit ohne Pause stoppt der Timer automatisch (vergessener Timer soll die Statistik nicht verfälschen). */
export const AUTO_STOP_MS = 4 * 60 * 60 * 1000;

/** Zeitpunkt, an dem der laufende Timer automatisch gestoppt wird – nur wenn er schon erreicht ist, sonst null. */
export function autoStopAt(entries: Entry[], now: Millis = Date.now()): Millis | null {
  const since = runningSince(entries, now);
  if (since === null) return null;
  const at = since + AUTO_STOP_MS;
  return at < now ? at : null;
}
