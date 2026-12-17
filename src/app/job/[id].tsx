import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateTimeField } from '../../components/DateTimeField';
import { ArticleField, OrderField, QuantityField, parseQuantity, type ArticleFieldHandle } from '../../components/EntryFields';
import { DimensionPicker } from '../../components/ValuePicker';
import { DeleteAction } from '../../components/DeleteAction';
import { HandoverCard } from '../../components/Handover';
import { Button, Card, Chip, SectionTitle, Segmented } from '../../components/ui';
import { useData } from '../../data/DataProvider';
import { SECTION_LABEL, timeByStep } from '../../domain/flows';
import { balanceMs, balancePct, compareShare, formatBalance, formatPct, orderArticle, sameOrder, WHOLE_ORDER } from '../../domain/targets';
import { jobName, jobTimes, reworkOf } from '../../domain/jobs';
import { reworkReasons } from '../../domain/suggestions';
import { formatClock, formatDuration, formatTime } from '../../domain/time';
import type { Job } from '../../domain/types';
import { articleLabel, useArticles } from '../../hooks/useArticles';
import { useDimensions } from '../../hooks/useDimensions';
import { useGroups } from '../../hooks/useGroups';
import { useJobActions } from '../../hooks/useJobActions';
import { useNow } from '../../hooks/useNow';
import { usePermissions } from '../../hooks/usePermissions';
import { useWork } from '../../hooks/useWork';
import { radius, spacing, usePalette } from '../../theme';

const HOUR = 3_600_000;

/** Auftrag ansehen/bearbeiten (`/job/<id>`, nach Abschluss mit `?done=1`) oder nachtragen (`/job/new`). */
export default function JobScreen() {
  const p = usePalette();
  const { id, done } = useLocalSearchParams<{ id: string; done?: string }>();
  const isNew = id === 'new';
  const { mutate } = useData();
  const work = useWork();
  const dims = useDimensions();
  const articles = useArticles();
  const groups = useGroups();
  const actions = useJobActions();
  const perms = usePermissions();
  const now = useNow(1000);
  const articleRef = useRef<ArticleFieldHandle>(null);
  const job = isNew ? undefined : work.all.jobsById.get(id);
  const readOnly = !!job && !work.isOwn(job);

  // Formularzustand
  const [loaded, setLoaded] = useState(isNew);
  const [orderNo, setOrderNo] = useState('');
  const [articleId, setArticleId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [valueIds, setValueIds] = useState<string[]>([]);
  const [startAt, setStartAt] = useState(() => Date.now() - HOUR);
  const [endAt, setEndAt] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  /** Beim Nachtragen: Auftrag oder Hilfsarbeit */
  const [newKind, setNewKind] = useState<'order' | 'support'>('order');

  if (job && !loaded) {
    setOrderNo(job.orderNo ?? '');
    setArticleId(job.articleId);
    setQuantity(job.quantity == null ? '' : String(job.quantity));
    setNote(job.note);
    setReason(job.reworkReason ?? '');
    setValueIds(job.valueIds);
    setLoaded(true);
  }
  if (!loaded) return null;
  if (!isNew && !job) return null;

  const kind = isNew ? newKind : job!.kind;
  const isSupport = kind === 'support';
  // Hilfsarbeit hat keinen Auftrag, Artikel und keine Stückzahl
  const fields = {
    orderNo: isSupport ? '' : orderNo,
    articleId: isSupport ? null : articleId,
    quantity: isSupport ? null : parseQuantity(quantity),
    note: note.trim(),
    valueIds,
    reworkReason: job?.kind === 'rework' ? reason : null,
  };

  const save = async () => {
    setError(null);
    if (!((await articleRef.current?.commit()) ?? true)) return;
    try {
      if (isNew) {
        await mutate((r) => r.jobs.createManual({ ...fields, kind: newKind }, startAt, endAt));
        router.back();
      } else {
        await mutate((r) => r.jobs.update(id, fields));
        setSaved(true);
      }
    } catch (e) {
      setError(`Speichern nicht möglich: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const entries = job ? (work.all.entriesOf.get(job.id) ?? []) : [];
  const times = job ? jobTimes(job, entries, now) : null;
  const reworks = job ? reworkOf(job.id, work.all.jobs, work.all.entries, now) : [];
  const reworkMs = reworks.reduce((s, r) => s + r.workMs, 0);
  const parent = job?.parentJobId ? work.all.jobsById.get(job.parentJobId) : undefined;
  const isRework = job?.kind === 'rework';
  const articleOf = (j: { articleId: string | null }) => (j.articleId ? articles.byId.get(j.articleId) : undefined);
  // Andere Timer am selben Auftrag (z.B. Kollegen) zählen zusammen gegen die Vorgabe
  const partners = job && !isRework ? work.all.jobs.filter((j) => j.id !== job.id && !j.deletedAt && sameOrder(job, j)) : [];
  // Vorgabe vom eigenen Artikel, sonst vom Artikel eines Kollegen (z.B. doppelt angelegter Artikel)
  const targetArticle = job ? orderArticle([job, ...partners], articles.byId) : undefined;
  const flow = groups.flowOf((job?.articleId ? articles.byId.get(job.articleId) : undefined) ?? targetArticle, job?.section ?? null);
  // Gesamtgerät: den anderen Teil (Display-Verheiratung / Gesamtmontage) direkt anschließend starten
  const otherSection = job?.kind === 'order' && job.section ? (job.section === 'display' ? 'assembly' : 'display') : null;
  const otherDone =
    !!job &&
    !!otherSection &&
    work.jobs.some((j) => j.kind === 'order' && j.section === otherSection && j.orderNo === job.orderNo && j.articleId === job.articleId);
  const startOther = async () => {
    if (!job || !otherSection) return;
    const steps = groups.flowOf(articleOf(job), otherSection).steps;
    await mutate((r) =>
      r.jobs.start({
        orderNo: job.orderNo,
        articleId: job.articleId,
        quantity: job.quantity,
        valueIds: job.valueIds,
        workers: job.workers ?? 1,
        section: otherSection,
        currentStep: steps[0] ?? null,
      }),
    );
    router.back();
  };
  const stepTimes = job ? timeByStep(entries, flow.steps, now).filter((s) => s.step !== null || entries.some((e) => e.step)) : [];
  const parts = job ? [{ job, entries }, ...partners.map((j) => ({ job: j, entries: work.all.entriesOf.get(j.id) ?? [] }))] : [];
  // Vorgabe im Verhältnis der geleisteten Zeit aufgeteilt: hier der Anteil dieses Timers
  const cmp = job && !isRework ? compareShare(parts, new Set([job.id]), targetArticle, flow.steps, now) : null;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Zeit nachtragen' : job ? jobName(job, articleOf(job)) : 'Auftrag' }} />

      {job && times && (
        <Card style={[styles.summary, done === '1' && { borderColor: p.success, borderWidth: 2 }]}>
          {done === '1' && <Text style={[styles.doneBadge, { color: p.success }]}>✓ Auftrag abgeschlossen</Text>}
          {job.kind === 'support' && <Text style={{ color: p.support, fontWeight: '700' }}>Hilfsarbeit – zählt nicht als Auftrag</Text>}
          <Text style={{ color: p.muted }}>Arbeitszeit</Text>
          <Text style={[styles.bigTime, { color: p.text }]}>{formatClock(times.workMs)}</Text>
          <View style={styles.statRow}>
            <Stat label="Gesamtzeit" value={formatDuration(times.totalMs)} hint="erster Start bis Abschluss" />
            {cmp?.targetMs ? (
              <Stat
                label="Vorgabe"
                value={formatDuration(cmp.targetMs)}
                hint={`Bilanz ${formatBalance(balanceMs(cmp.actualMs, cmp.targetMs))}`}
                color={cmp.actualMs > cmp.targetMs ? p.danger : p.success}
              />
            ) : (
              <Stat label="Pausen" value={formatDuration(times.pausedMs)} />
            )}
            {job.kind === 'order' && (
              <Stat
                label="Nacharbeit"
                value={reworkMs > 0 ? formatDuration(reworkMs) : '–'}
                color={reworkMs > 0 ? p.warning : undefined}
              />
            )}
          </View>
          <Text style={{ color: p.muted, fontSize: 12 }}>
            {formatTime(times.firstStart)} –{' '}
            {job.finishedAt ? formatTime(job.finishedAt) : job.status === 'running' ? 'läuft' : 'pausiert'}
            {parent ? `  ·  Nacharbeit zu ${jobName(parent, articleOf(parent))}` : ''}
          </Text>
          {readOnly ? (
            <Text style={[styles.owner, { color: p.muted, backgroundColor: p.track }]}>
              Auftrag von {job.createdBy ? work.nameOf(job.createdBy) : 'einer anderen Person'} – nur lesbar
            </Text>
          ) : (
            <JobButtons job={job} actions={actions} onReopen={() => mutate((r) => r.jobs.reopen(job.id))} />
          )}
          {done === '1' && otherSection && !otherDone && (
            <Button
              title={`Weiter mit ${SECTION_LABEL[otherSection]}`}
              icon="play"
              variant="success"
              size="large"
              onPress={() => void startOther()}
            />
          )}
          {done === '1' && <Button title="Fertig" variant="secondary" onPress={() => router.back()} />}
        </Card>
      )}

      {/* Mit mehreren Personen abgeschlossen: Mitarbeitende benennen und ihre Zeit übergeben (nur mit Team) */}
      {job && done === '1' && perms.team && !readOnly && <HandoverCard job={job} entries={entries} label={jobName(job, articleOf(job))} />}

      {job && cmp && (cmp.targetMs !== null || stepTimes.length > 0) && (
        <Card style={{ gap: spacing.xs }}>
          <SectionTitle>
            {flow.steps.length ? `Arbeitsschritte${job.onlyStep ? ' (nur ein Schritt)' : ''}` : 'Vorgabe'}
            {partners.length ? ' · dein Anteil' : ''}
          </SectionTitle>
          <View style={styles.stepRow}>
            <Text style={[styles.th, { color: p.muted, flex: 1 }]}>{flow.steps.length ? 'Schritt' : ''}</Text>
            <Text style={[styles.th, styles.num, { color: p.muted }]}>Ist</Text>
            <Text style={[styles.th, styles.num, { color: p.muted }]}>Soll</Text>
            <Text style={[styles.th, styles.num, { color: p.muted }]}>Bilanz</Text>
          </View>
          {[
            ...cmp.byStep,
            ...stepTimes.filter((t) => !cmp.byStep.some((b) => b.step === (t.step ?? ''))).map((t) => ({ step: t.step ?? '', actualMs: t.ms, targetMs: null })),
          ].map((s) => {
            const current = s.step === job.currentStep && job.status !== 'done';
            const bal = s.targetMs === null ? null : balanceMs(s.actualMs, s.targetMs);
            return (
              <View key={s.step || '-'} style={styles.stepRow}>
                <Text style={{ color: current ? p.primary : p.text, flex: 1, fontWeight: current ? '700' : '400' }} numberOfLines={1}>
                  {s.step === WHOLE_ORDER ? (flow.steps.length ? 'ohne Schritt' : 'Ganzer Auftrag') : s.step}
                  {current ? '  ←' : ''}
                </Text>
                <Text style={[styles.num, { color: p.text }]}>{formatDuration(s.actualMs)}</Text>
                <Text style={[styles.num, { color: p.muted }]}>{s.targetMs === null ? '–' : formatDuration(s.targetMs)}</Text>
                <Text style={[styles.num, { color: bal === null ? p.muted : bal < 0 ? p.danger : p.success, fontWeight: '600' }]}>
                  {bal === null ? '–' : formatBalance(bal)}
                </Text>
              </View>
            );
          })}
          {cmp.byStep.length > 1 && (
            <View style={[styles.stepRow, styles.totalRow, { borderTopColor: p.border }]}>
              <Text style={{ color: p.text, flex: 1, fontWeight: '700' }}>Gesamt</Text>
              <Text style={[styles.num, { color: p.text, fontWeight: '700' }]}>{formatDuration(cmp.actualMs)}</Text>
              <Text style={[styles.num, { color: p.muted }]}>{cmp.targetMs === null ? '–' : formatDuration(cmp.targetMs)}</Text>
              <Text style={[styles.num, { color: cmp.targetMs === null ? p.muted : cmp.actualMs > cmp.targetMs ? p.danger : p.success, fontWeight: '700' }]}>
                {cmp.targetMs === null ? '–' : formatBalance(balanceMs(cmp.actualMs, cmp.targetMs))}
              </Text>
            </View>
          )}
          {cmp.targetMs !== null && (
            <Text style={{ color: cmp.actualMs > cmp.targetMs ? p.danger : p.success, fontSize: 13, fontWeight: '600' }}>
              {cmp.actualMs > cmp.targetMs
                ? `${formatDuration(cmp.actualMs - cmp.targetMs)} länger als geplant (${formatPct(balancePct(cmp.deltaPct))})`
                : `${formatDuration(cmp.targetMs - cmp.actualMs)} schneller als geplant (${formatPct(balancePct(cmp.deltaPct))})`}
            </Text>
          )}
          {partners.length > 0 && cmp.share !== undefined && (
            <Text style={{ color: p.muted, fontSize: 12 }}>
              Dein Anteil an der Arbeitszeit: {Math.round(cmp.share * 100)} %
              {cmp.orderTargetMs ? ` · Soll gesamt ${formatDuration(cmp.orderTargetMs)}, davon dein Anteil ${formatDuration(cmp.targetMs ?? 0)}` : ''}
            </Text>
          )}
          {cmp.targetMs === null && (
            <Text style={{ color: p.muted, fontSize: 12 }}>Für diesen Artikel sind noch keine Vorgabezeiten hinterlegt (Artikel → Vorgabezeiten).</Text>
          )}
        </Card>
      )}

      {job && partners.length > 0 && (
        <Card style={{ gap: spacing.xs }}>
          <SectionTitle>Am Auftrag beteiligt</SectionTitle>
          {parts.map(({ job: j }) => (
            <Text key={j.id} style={{ color: p.text, fontWeight: j.id === job.id ? '700' : '400', paddingVertical: 2 }} numberOfLines={1}>
              {j.id === job.id ? 'Dieser Timer' : work.nameOf(j.createdBy)}
              {j.status === 'running' ? ' · läuft' : j.status === 'paused' ? ' · pausiert' : ' · fertig'}
            </Text>
          ))}
          <Text style={{ color: p.muted, fontSize: 12 }}>
            Die Vorgabe wird im Verhältnis der geleisteten Zeit aufgeteilt; oben steht dein Anteil. Zeiten anderer sind nicht
            einsehbar.
          </Text>
        </Card>
      )}

      {reworks.length > 0 && (
        <Card style={{ gap: spacing.sm }}>
          <SectionTitle>Nacharbeit</SectionTitle>
          {reworks.map((r) => (
            <Pressable key={r.job.id} onPress={() => router.push(`/job/${r.job.id}`)} style={styles.listRow}>
              <Text style={{ color: p.text, flex: 1 }} numberOfLines={1}>
                {r.job.reworkReason ?? (r.job.status === 'done' ? 'ohne Grund' : 'läuft noch')}
              </Text>
              <Text style={{ color: p.warning, fontWeight: '700' }}>{formatDuration(r.workMs)}</Text>
            </Pressable>
          ))}
        </Card>
      )}

      {readOnly && job && (
        <Card style={{ gap: spacing.sm }}>
          <InfoRow label="Auftrag" value={job.orderNo ?? '–'} />
          <InfoRow label="Artikel" value={articleOf(job) ? articleLabel(articleOf(job)!) : '–'} />
          {articleOf(job)?.device ? <InfoRow label="Endgerät" value={articleOf(job)!.device} /> : null}
          {job.kind === 'order' && <InfoRow label="Stückzahl" value={job.quantity == null ? '–' : String(job.quantity)} />}
          {isRework && <InfoRow label="Grund" value={job.reworkReason ?? '–'} />}
          {job.note ? <InfoRow label="Notiz" value={job.note} /> : null}
        </Card>
      )}

      {!readOnly && (
        <>
          <Card style={{ gap: spacing.lg }}>
            {isNew && (
              <Segmented
                options={[
                  { value: 'order', label: 'Auftrag' },
                  { value: 'support', label: 'Hilfsarbeit' },
                ]}
                value={newKind}
                onChange={setNewKind}
              />
            )}
            {isNew && (
              <View>
                <DateTimeField label="Start" value={startAt} onChange={setStartAt} />
                <DateTimeField label="Ende" value={endAt} onChange={setEndAt} />
              </View>
            )}
            {!isSupport && (
              <View>
                <SectionTitle>Auftrag</SectionTitle>
                <OrderField value={orderNo} onChange={setOrderNo} />
              </View>
            )}
            {!isSupport && (
              <View>
                <SectionTitle>Artikel</SectionTitle>
                <ArticleField ref={articleRef} articles={articles} value={articleId} onChange={setArticleId} />
              </View>
            )}
            {!isRework && !isSupport && (
              <View>
                <SectionTitle>Stückzahl</SectionTitle>
                <QuantityField value={quantity} onChange={setQuantity} />
              </View>
            )}
            {isRework && (
              <View style={{ gap: spacing.sm }}>
                <SectionTitle>Grund der Nacharbeit</SectionTitle>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Grund"
                  placeholderTextColor={p.muted}
                  accessibilityLabel="Grund der Nacharbeit"
                  style={[styles.input, { color: p.text, borderColor: p.border }]}
                />
                <View style={styles.chips}>
                  {reworkReasons(work.all.jobs).map((s) => (
                    <Chip key={s} label={s} selected={s === reason.trim()} onPress={() => setReason(s)} />
                  ))}
                </View>
              </View>
            )}
            <DimensionPicker dims={dims} selected={valueIds} onChange={setValueIds} />
            <View>
              <SectionTitle>{isSupport ? 'Wobei geholfen?' : 'Notiz'}</SectionTitle>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={isSupport ? 'z.B. Kollegen bei Montage unterstützt (optional)' : 'Optional'}
                placeholderTextColor={p.muted}
                multiline
                accessibilityLabel="Notiz"
                style={[styles.input, { color: p.text, borderColor: p.border, minHeight: 60 }]}
              />
            </View>
          </Card>

          {error && <Text style={{ color: p.danger }}>{error}</Text>}
          {saved && <Text style={{ color: p.success }}>Gespeichert.</Text>}
          <Button
            title={isNew ? 'Nachtragen' : 'Änderungen speichern'}
            icon="checkmark"
            onPress={() => void save()}
            disabled={isNew && endAt <= startAt}
          />
        </>
      )}

      {job && entries.length > 0 && (
        <Card style={{ gap: spacing.xs }}>
          <SectionTitle>Arbeitsabschnitte ({entries.length})</SectionTitle>
          {entries.map((e) => (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              accessibilityLabel={`Abschnitt ${formatTime(e.startAt)}${e.step ? ` ${e.step}` : ''} bearbeiten`}
              disabled={readOnly}
              onPress={() => router.push(`/entry/${e.id}`)}
              style={styles.listRow}
            >
              <Text style={{ color: p.text, flex: 1 }} numberOfLines={1}>
                {formatTime(e.startAt)} – {e.endAt ? formatTime(e.endAt) : 'läuft'}
                {e.step ? <Text style={{ color: p.muted }}>{`  ·  ${e.step}`}</Text> : null}
              </Text>
              <Text style={{ color: p.muted }}>{formatDuration((e.endAt ?? now) - e.startAt)}</Text>
            </Pressable>
          ))}
          {!readOnly && <Text style={{ color: p.muted, fontSize: 12 }}>Antippen, um Zeit oder Schritt zu ändern oder den Abschnitt zu löschen.</Text>}
        </Card>
      )}

      {job && !isNew && (
        <DeleteAction
          kind="job"
          targetId={job.id}
          owner={work.ownerOf(job)}
          ownerName={work.nameOf(work.ownerOf(job))}
          label={jobName(job, articleOf(job))}
          title={isRework ? 'Nacharbeit löschen' : job.kind === 'support' ? 'Hilfsarbeit löschen' : 'Auftrag löschen'}
          hint="Löscht auch alle Abschnitte und Nacharbeiten dieses Auftrags."
          doDelete={(r) => r.jobs.remove(job.id)}
          onDone={() => router.back()}
        />
      )}
    </ScrollView>
  );
}

function JobButtons({ job, actions, onReopen }: { job: Job; actions: ReturnType<typeof useJobActions>; onReopen: () => void }) {
  if (job.status === 'done') {
    return (
      <View style={styles.buttonRow}>
        {job.kind === 'order' && (
          <View style={{ flex: 1 }}>
            <Button title="Nacharbeit" icon="construct-outline" variant="warning" onPress={() => void actions.startRework(job)} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button title="Wieder öffnen" icon="refresh" variant="secondary" onPress={onReopen} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.buttonRow}>
      <View style={{ flex: 1 }}>
        {job.status === 'running' ? (
          <Button title="Pause" icon="pause" variant="secondary" onPress={() => void actions.pause(job)} />
        ) : (
          <Button title="Weiter" icon="play" variant="success" onPress={() => void actions.resume(job)} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Button
          title="Fertig"
          icon="checkmark"
          variant={job.kind === 'rework' ? 'warning' : 'primary'}
          onPress={() => void actions.finish(job)}
        />
      </View>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return (
    <View style={styles.listRow}>
      <Text style={{ color: p.muted, width: 80 }}>{label}</Text>
      <Text style={{ color: p.text, fontWeight: '600', flex: 1 }}>{value}</Text>
    </View>
  );
}

function Stat({ label, value, hint, color }: { label: string; value: string; hint?: string; color?: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: p.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: color ?? p.text, fontWeight: '700', fontSize: 16 }}>{value}</Text>
      {hint && <Text style={{ color: p.muted, fontSize: 10 }}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  totalRow: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.xs, paddingTop: spacing.sm },
  th: { fontSize: 12, fontWeight: '600' },
  num: { width: 64, textAlign: 'right', fontVariant: ['tabular-nums'] },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl * 2 },
  summary: { gap: spacing.sm },
  doneBadge: { fontWeight: '800', fontSize: 16 },
  owner: { padding: spacing.sm, borderRadius: radius.sm, overflow: 'hidden', marginTop: spacing.sm },
  bigTime: { fontSize: 52, fontWeight: '300', fontVariant: ['tabular-nums'] },
  statRow: { flexDirection: 'row', gap: spacing.md },
  buttonRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 16 },
});
