import { activeFilterCount, EMPTY_HISTORY_FILTER, isFiltered, matchesHistory, type HistoryFilter } from '../src/domain/history';
import type { Entry, Job } from '../src/domain/types';

const at = (s: string) => new Date(s).getTime();
const NOW = at('2026-12-16T12:00:00');
const meta = { createdAt: 0, updatedAt: 0, deletedAt: null };

function job(p: Partial<Job>): Job {
  return {
    id: 'j', kind: 'order', status: 'done', parentJobId: null, articleId: null, orderNo: null, quantity: null, note: '',
    valueIds: [], reworkReason: null, startedAt: at('2026-12-16T07:00:00'), finishedAt: null, createdBy: null,
    currentStep: null, ...meta, ...p,
  } as Job;
}
const entry = (start: string, end: string | null): Entry => ({ id: 'e', jobId: 'j', startAt: at(start), endAt: end ? at(end) : null, step: null, workers: 1, ...meta }) as Entry;
const f = (p: Partial<HistoryFilter>): HistoryFilter => ({ ...EMPTY_HISTORY_FILTER, ...p });

describe('Filter im Verlauf', () => {
  it('Suche in Auftragsnummer, Artikel und Notiz; Nacharbeit über ihren Auftrag', () => {
    const j = job({ orderNo: '2600123', note: 'Kratzer links' });
    const art = { number: '07123456', name: 'Halter' };
    expect(matchesHistory(j, [], art, f({ query: '2600' }), NOW)).toBe(true);
    expect(matchesHistory(j, [], art, f({ query: 'halt' }), NOW)).toBe(true);
    expect(matchesHistory(j, [], art, f({ query: 'kratzer' }), NOW)).toBe(true);
    expect(matchesHistory(j, [], art, f({ query: '999' }), NOW)).toBe(false);
    const rw = job({ id: 'r', kind: 'rework', parentJobId: 'j', reworkReason: 'Schraube fehlt' });
    expect(matchesHistory(rw, [], null, f({ query: 'Halter' }), NOW, { job: j, article: art })).toBe(true);
    expect(matchesHistory(rw, [], null, f({ query: 'schraube' }), NOW)).toBe(true);
  });

  it('Art und Status', () => {
    const open = job({ status: 'paused' });
    const rw = job({ kind: 'rework', status: 'done' });
    expect(matchesHistory(open, [], null, f({ kind: 'rework' }), NOW)).toBe(false);
    expect(matchesHistory(rw, [], null, f({ kind: 'rework' }), NOW)).toBe(true);
    expect(matchesHistory(open, [], null, f({ status: 'open' }), NOW)).toBe(true);
    expect(matchesHistory(open, [], null, f({ status: 'done' }), NOW)).toBe(false);
    expect(matchesHistory(job({ status: 'running' }), [], null, f({ status: 'open' }), NOW)).toBe(true);
  });

  it('Zeitraum nach Arbeitszeit (ohne Abschnitte: Startzeit)', () => {
    const old = job({ startedAt: at('2026-11-02T07:00:00') });
    expect(matchesHistory(old, [entry('2026-11-02T07:00:00', '2026-11-02T09:00:00')], null, f({ period: 'month' }), NOW)).toBe(false);
    // im November gestartet, heute nochmal daran gearbeitet → zählt für heute
    expect(matchesHistory(old, [entry('2026-12-16T08:00:00', null)], null, f({ period: 'today' }), NOW)).toBe(true);
    expect(matchesHistory(job({}), [], null, f({ period: 'week' }), NOW)).toBe(true);
    expect(matchesHistory(job({ startedAt: at('2026-12-13T07:00:00') }), [], null, f({ period: 'week' }), NOW)).toBe(false);
  });

  it('zählt aktive Filter', () => {
    expect(isFiltered(EMPTY_HISTORY_FILTER)).toBe(false);
    expect(isFiltered(f({ query: ' x ' }))).toBe(true);
    expect(activeFilterCount(f({ kind: 'order', period: 'week' }))).toBe(2);
  });
});
