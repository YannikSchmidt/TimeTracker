import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useData, useQuery } from '../data/DataProvider';
import { autoStopAt, jobName, runningSince } from '../domain/jobs';
import { formatTime } from '../domain/time';
import { useNow } from '../hooks/useNow';
import { radius, spacing, usePalette } from '../theme';
import { Button } from './ui';

const NOTICE_KEY = 'timetracker.autoStopNotice';
const DAY = 24 * 60 * 60 * 1000;

/** Hinweis nach dem automatischen Stopp – bleibt (auch nach Neuladen), bis „OK“ oder „Fortsetzen“ getippt ist. */
interface Notice {
  jobId: string;
  label: string;
  since: number;
  at: number;
}

function loadNotice(): Notice | null {
  try {
    const raw = globalThis.localStorage?.getItem(NOTICE_KEY);
    return raw ? (JSON.parse(raw) as Notice) : null;
  } catch {
    return null;
  }
}

function storeNotice(notice: Notice | null): void {
  try {
    if (notice) globalThis.localStorage?.setItem(NOTICE_KEY, JSON.stringify(notice));
    else globalThis.localStorage?.removeItem(NOTICE_KEY);
  } catch {
    // ohne Speicher erscheint der Hinweis nur bis zum Neuladen
  }
}

/**
 * Automatischer Stopp: Läuft der Timer 4 h am Stück ohne Pause (Schrittwechsel zählen nicht als Pause), endet die
 * Zeit genau dort – die Zeit danach wird nicht gezählt. Geprüft beim Öffnen, nach jeder Änderung und jede Minute;
 * war die App geschlossen, wird beim nächsten Öffnen rückwirkend gestoppt.
 */
export function AutoStop() {
  const p = usePalette();
  const { mutate } = useData();
  const now = useNow(60_000);
  const { data } = useQuery(async (r) => {
    const open = await r.jobs.listOpen();
    const job = open.find((j) => j.status === 'running') ?? null;
    if (!job) return null;
    const t = Date.now();
    const entries = (await r.entries.listInRange(t - 3 * DAY, t + DAY)).filter((e) => e.jobId === job.id);
    const article = job.articleId ? await r.articles.get(job.articleId) : null;
    return { job, entries, article };
  });
  const [notice, setNotice] = useState<Notice | null>(() => loadNotice());
  const busy = useRef<string | null>(null);

  const job = data?.job ?? null;
  const at = data ? autoStopAt(data.entries, now) : null;
  const since = data ? runningSince(data.entries, now) : null;

  useEffect(() => {
    if (!job || at === null || since === null) return;
    const key = `${job.id}:${at}`;
    if (busy.current === key) return;
    busy.current = key;
    const next: Notice = { jobId: job.id, label: jobName(job, data?.article), since, at };
    mutate((r) => r.jobs.pauseAt(job.id, at))
      .then(() => {
        storeNotice(next);
        setNotice(next);
      })
      .catch(() => {
        // nächste Minute erneut versuchen
        busy.current = null;
      });
  }, [job, at, since, data?.article, mutate]);

  if (!notice) return null;

  const close = () => {
    storeNotice(null);
    setNotice(null);
  };
  const resume = async () => {
    close();
    await mutate((r) => r.jobs.resume(notice.jobId)).catch(() => {});
  };
  const edit = () => {
    close();
    router.push(`/job/${notice.jobId}`);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: p.card }]} accessibilityRole="alert">
          <Text style={[styles.title, { color: p.text }]}>Timer automatisch gestoppt</Text>
          <Text style={{ color: p.text }}>
            „{notice.label}“ lief 4 Stunden ohne Pause ({formatTime(notice.since)}–{formatTime(notice.at)} Uhr). Die Zeit danach
            wird nicht gezählt.
          </Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button title="OK" onPress={close} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Fortsetzen" icon="play" variant="success" onPress={() => void resume()} />
            </View>
          </View>
          <Pressable accessibilityRole="link" onPress={edit}>
            <Text style={{ color: p.primary }}>Doch weitergearbeitet? Abschnitt bearbeiten</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 440, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 20, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
});
