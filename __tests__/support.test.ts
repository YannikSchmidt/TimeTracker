import { jobName, jobTitle } from '../src/domain/jobs';
import { EMPTY_HISTORY_FILTER, matchesHistory } from '../src/domain/history';
import { computeKpis } from '../src/domain/stats';
import { segmentsWithJob } from '../src/domain/jobs';
import { DEFAULT_SETTINGS } from '../src/domain/types';
import { createMemoryStore } from '../src/repositories/memory';

const MIN = 60_000;
function store() {
  let id = 0;
  let clock = new Date('2026-12-17T07:00:00').getTime();
  const s = createMemoryStore({ makeId: () => `x${++id}`, now: () => clock, owner: () => 'sergej' });
  return { ...s, tick: (ms: number) => (clock += ms), now: () => clock };
}

describe('Hilfsarbeit', () => {
  it('eigener Timer-Typ; pausiert den laufenden Auftrag; zählt getrennt in der Statistik', async () => {
    const s = store();
    const order = await s.repos.jobs.start({ orderNo: '2600555' });
    s.tick(60 * MIN);
    const help = await s.repos.jobs.start({ kind: 'support' });
    expect(help.kind).toBe('support');
    expect((await s.repos.jobs.get(order.id))?.status).toBe('paused');
    s.tick(30 * MIN);
    await s.repos.jobs.update(help.id, { note: 'Ben bei Montage unterstützt' });
    await s.repos.jobs.finish(help.id);
    const jobs = await s.repos.jobs.listAll();
    const entries = await s.repos.entries.listAll();
    const range = { start: s.now() - 24 * 60 * MIN, end: s.now() + MIN };
    const k = computeKpis(segmentsWithJob(entries, jobs), range, DEFAULT_SETTINGS, s.now());
    expect(k.totalMs).toBe(90 * MIN);
    expect(k.supportMs).toBe(30 * MIN);
    expect(k.reworkMs).toBe(0);
    expect(k.jobCount).toBe(1); // Hilfsarbeit ist kein Auftrag
    const saved = jobs.find((j) => j.id === help.id)!;
    expect(jobName(saved)).toBe('Hilfsarbeit · Ben bei Montage unterstützt');
    expect(jobTitle(saved)).toBe('Hilfsarbeit');
    expect(jobName({ kind: 'support', orderNo: null, note: '' })).toBe('Hilfsarbeit');
  });

  it('nachtragen und im Verlauf filtern', async () => {
    const s = store();
    const t = s.now();
    const help = await s.repos.jobs.createManual({ kind: 'support', note: 'Lager aufräumen' }, t - 60 * MIN, t - 30 * MIN);
    expect(help).toMatchObject({ kind: 'support', status: 'done' });
    const f = { ...EMPTY_HISTORY_FILTER, kind: 'support' as const };
    expect(matchesHistory(help, [], null, f, t)).toBe(true);
    expect(matchesHistory({ ...help, kind: 'order' }, [], null, f, t)).toBe(false);
    expect(matchesHistory(help, [], null, { ...EMPTY_HISTORY_FILTER, query: 'lager' }, t)).toBe(true);
  });
});
