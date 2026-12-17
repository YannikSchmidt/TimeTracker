import { Ionicons } from '@expo/vector-icons';
import { format, startOfDay } from 'date-fns';
import { de } from 'date-fns/locale';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import { JobRow } from '../../components/JobRow';
import { Empty, Segmented } from '../../components/ui';
import {
  activeFilterCount,
  EMPTY_HISTORY_FILTER,
  isFiltered,
  matchesHistory,
  type HistoryFilter,
} from '../../domain/history';
import { dailyTotals } from '../../domain/stats';
import { dayKey, formatDuration } from '../../domain/time';
import type { Job } from '../../domain/types';
import { useArticles } from '../../hooks/useArticles';
import { useNow } from '../../hooks/useNow';
import { useWork } from '../../hooks/useWork';
import { radius, spacing, usePalette } from '../../theme';

export default function HistoryScreen() {
  const p = usePalette();
  const work = useWork();
  const articles = useArticles();
  const now = useNow(30_000);
  // Datenschutz: Der Verlauf zeigt nur die eigenen Aufträge – Zeiten anderer sind nicht einsehbar.
  const view = work.view('me');

  const [filter, setFilter] = useState<HistoryFilter>(EMPTY_HISTORY_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const set = (patch: Partial<HistoryFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const filtered = isFiltered(filter);

  // Aufträge nach Tag des ersten Starts; Nacharbeit erscheint direkt unter ihrem Auftrag (wenn der auch angezeigt wird)
  const { sections, count } = useMemo(() => {
    const articleOf = (j: Job) => (j.articleId ? articles.byId.get(j.articleId) : undefined);
    const visible = new Set(
      view.jobs
        .filter((j) => {
          const parentJob = j.parentJobId ? view.jobsById.get(j.parentJobId) : undefined;
          const parent = parentJob ? { job: parentJob, article: articleOf(parentJob) } : undefined;
          return matchesHistory(j, view.entriesOf.get(j.id) ?? [], articleOf(j), filter, now, parent);
        })
        .map((j) => j.id),
    );
    const nested = (j: Job) => j.kind === 'rework' && !!j.parentJobId && visible.has(j.parentJobId);
    const reworkByParent = new Map<string, Job[]>();
    for (const j of view.jobs) {
      if (visible.has(j.id) && nested(j)) reworkByParent.set(j.parentJobId!, [...(reworkByParent.get(j.parentJobId!) ?? []), j]);
    }
    const byDay = new Map<string, { dayStart: number; data: Job[] }>();
    for (const j of [...view.jobs].sort((a, b) => b.startedAt - a.startedAt)) {
      if (!visible.has(j.id) || nested(j)) continue;
      const key = dayKey(j.startedAt);
      const section = byDay.get(key) ?? { dayStart: startOfDay(j.startedAt).getTime(), data: [] };
      section.data.push(j, ...(reworkByParent.get(j.id) ?? []).sort((a, b) => a.startedAt - b.startedAt));
      byDay.set(key, section);
    }
    // Tagessumme nur aus den angezeigten Aufträgen
    const totals = dailyTotals(
      view.segments.filter((seg) => visible.has(seg.jobId)),
      { start: 0, end: Number.MAX_SAFE_INTEGER },
      now,
    );
    return {
      count: visible.size,
      sections: [...byDay.entries()].map(([key, s]) => ({
        key,
        title: format(s.dayStart, 'EEEE, d. MMMM yyyy', { locale: de }),
        total: totals.get(key) ?? 0,
        data: s.data,
      })),
    };
  }, [view, now, filter, articles]);
  const nFilters = activeFilterCount(filter);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.filterBox}>
        <View style={styles.searchRow}>
          <View style={[styles.search, { borderColor: p.border, backgroundColor: p.card }]}>
            <Ionicons name="search" size={18} color={p.muted} />
            <TextInput
              value={filter.query}
              onChangeText={(query) => set({ query })}
              placeholder="Auftrag, Artikel, Notiz …"
              placeholderTextColor={p.muted}
              accessibilityLabel="Verlauf durchsuchen"
              style={[styles.searchInput, { color: p.text }]}
            />
            {filter.query !== '' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={8} onPress={() => set({ query: '' })}>
                <Ionicons name="close-circle" size={18} color={p.muted} />
              </Pressable>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter"
            accessibilityState={{ expanded: showFilters }}
            onPress={() => setShowFilters((v) => !v)}
            style={[styles.filterBtn, { borderColor: nFilters ? p.primary : p.border, backgroundColor: nFilters ? p.primary : p.card }]}
          >
            <Ionicons name="options-outline" size={20} color={nFilters ? p.onPrimary : p.text} />
            {nFilters > 0 && <Text style={{ color: p.onPrimary, fontWeight: '700' }}>{nFilters}</Text>}
          </Pressable>
        </View>
        {showFilters && (
          <View style={{ gap: spacing.xs }}>
            <Text style={[styles.filterLabel, { color: p.muted }]}>Art</Text>
            <Segmented
              options={[
                { value: 'all', label: 'Alle' },
                { value: 'order', label: 'Aufträge' },
                { value: 'rework', label: 'Nacharbeit' },
                { value: 'support', label: 'Hilfsarbeit' },
              ]}
              value={filter.kind}
              onChange={(kind) => set({ kind })}
            />
            <Text style={[styles.filterLabel, { color: p.muted }]}>Status</Text>
            <Segmented
              options={[
                { value: 'all', label: 'Alle' },
                { value: 'open', label: 'Offen' },
                { value: 'done', label: 'Fertig' },
              ]}
              value={filter.status}
              onChange={(status) => set({ status })}
            />
            <Text style={[styles.filterLabel, { color: p.muted }]}>Zeitraum</Text>
            <Segmented
              options={[
                { value: 'all', label: 'Immer' },
                { value: 'today', label: 'Heute' },
                { value: 'week', label: 'Woche' },
                { value: 'month', label: 'Monat' },
              ]}
              value={filter.period}
              onChange={(period) => set({ period })}
            />
          </View>
        )}
        {filtered && (
          <View style={styles.resultRow}>
            <Text style={{ color: p.muted }}>
              {count} {count === 1 ? 'Auftrag' : 'Aufträge'} gefunden
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setFilter(EMPTY_HISTORY_FILTER)} hitSlop={8}>
              <Text style={{ color: p.primary }}>Filter zurücksetzen</Text>
            </Pressable>
          </View>
        )}
      </View>
      <SectionList
        keyboardShouldPersistTaps="handled"
        sections={sections}
        keyExtractor={(j) => j.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        renderSectionHeader={({ section }) => (
          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: p.text }]}>{section.title}</Text>
            <Text style={{ color: p.muted, fontWeight: '600' }}>Arbeitszeit {formatDuration(section.total)}</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <View style={item.kind === 'rework' && item.parentJobId ? styles.indent : undefined}>
            <JobRow
              job={item}
              entries={view.entriesOf.get(item.id) ?? []}
              article={item.articleId ? articles.byId.get(item.articleId) : undefined}
              now={now}
            />
          </View>
        )}
        ListEmptyComponent={
          <Empty
            text={
              !work.loaded
                ? 'Lädt …'
                : filtered
                  ? 'Keine Aufträge für diese Suche bzw. diesen Filter.'
                  : 'Noch keine Aufträge. Starte im Timer-Tab oder trage Zeit nach.'
            }
          />
        }
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zeit nachtragen"
        onPress={() => router.push('/job/new')}
        style={({ pressed }) => [styles.fab, { backgroundColor: p.primary, opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="add" size={30} color={p.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, paddingTop: 0, paddingBottom: 100 },
  filterBox: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  searchRow: { flexDirection: 'row', gap: spacing.sm },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, height: 44 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, height: '100%' },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, height: 44 },
  filterLabel: { fontSize: 12, fontWeight: '600', marginTop: spacing.xs },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  indent: { marginLeft: spacing.xl },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: spacing.xl,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
