import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { JobPhoto, JobReport, JobRequest, Preexisting, ServiceId, TrackRecord } from '../data/types';
import { notify } from '../lib/notify';
import { currentUserId } from '../lib/requests';
import { fetchTrackRecords, fmtStamp, reasonLabel, signOff, SLOT_META, slotHint, SUSPEND_AT, timeLeft } from '../lib/trust';
import { colors, fonts, radius, space } from '../theme';
import { pickMedia, showPhotoSourceSheetIOS, type PhotoSource } from './onboarding';
import { ActionSheet } from './sheet';
import { Button, Card, Field, Icon, Label, Row, type IconName } from './ui';

// ---------- track record ----------

/**
 * A Revivor's track record from the database. Match by account id, or by display name for the
 * sample profiles in src/data/mock.ts (DEMO: the seeded accounts share those names).
 */
export function useTrackRecord(match: { userId?: string | null; name?: string; me?: boolean }): TrackRecord | null {
  const [record, setRecord] = useState<TrackRecord | null>(null);
  const { userId, name, me } = match;
  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        try {
          const [all, myId] = await Promise.all([fetchTrackRecords(), me ? currentUserId() : Promise.resolve(null)]);
          const id = me ? myId : userId;
          const found = (id ? all.find((r) => r.userId === id) : undefined) ?? (name ? all.find((r) => r.name === name) : undefined);
          if (live) setRecord(found ?? null);
        } catch {
          // Track record is extra; the screen works without it.
        }
      })();
      return () => {
        live = false;
      };
    }, [userId, name, me]),
  );
  return record;
}

export function TrackRecordStats({ record, onNavy }: { record: TrackRecord; onNavy?: boolean }) {
  const fg = onNavy ? colors.cream : colors.ink;
  const sub = onNavy ? colors.mutedOnNavy : colors.muted;
  const bad = record.unresolvedReports > 0;
  const stat = (big: string, small: string, icon: IconName, warn?: boolean) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
      <Row gap={5}>
        <Icon name={icon} size={15} color={warn ? (onNavy ? colors.cream : colors.brick) : fg} />
        <Text style={[styles.statBig, { color: warn && !onNavy ? colors.brick : fg }]}>{big}</Text>
      </Row>
      <Text style={[styles.statSmall, { color: sub }]}>{small}</Text>
    </View>
  );
  return (
    <Row gap={0} style={{ alignItems: 'flex-start' }}>
      {stat(String(record.jobsCompleted), 'Jobs completed', 'check-decagram')}
      {stat(record.avgRating != null ? record.avgRating.toFixed(1) : 'New', record.ratingCount ? `${record.ratingCount} rating${record.ratingCount === 1 ? '' : 's'}` : 'No ratings yet', 'star')}
      {stat(String(record.unresolvedReports), 'Unresolved reports', bad ? 'alert-circle' : 'shield-check-outline', bad)}
    </Row>
  );
}

/** Track record card with the "fixed reports don't count" footnote. */
export function TrackRecordCard({ record, title = 'Track record on REVO' }: { record: TrackRecord; title?: string }) {
  const first = record.name.split(' ')[0];
  return (
    <Card style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label>{title}</Label>
        <Pressable onPress={() => router.push('/fair')} hitSlop={8}>
          <Text style={styles.link}>HOW IT WORKS</Text>
        </Pressable>
      </Row>
      <TrackRecordStats record={record} />
      {record.suspended ? (
        <View style={styles.warn}>
          <Icon name="account-cancel-outline" size={18} color={colors.brick} />
          <Text style={styles.warnText}>Suspended after {SUSPEND_AT} unresolved reports. Removed from the job board.</Text>
        </View>
      ) : null}
      <Text style={styles.fine}>
        From jobs done through REVO.{record.fixedReports ? ` ${first} fixed ${record.fixedReports} reported problem${record.fixedReports === 1 ? '' : 's'}.` : ''} Reports a
        mechanic fixes don’t count against them.
      </Text>
    </Card>
  );
}

// ---------- pre-existing issues ----------

const PREEXISTING: { key: keyof Omit<Preexisting, 'note'>; label: string; icon: IconName }[] = [
  { key: 'checkEngine', label: 'Check engine light is on', icon: 'engine-outline' },
  { key: 'warningLights', label: 'Other warning lights are on', icon: 'car-light-alert' },
  { key: 'leak', label: 'Existing leak', icon: 'water-alert-outline' },
  { key: 'recentWork', label: 'Recent work done elsewhere', icon: 'wrench-clock' },
];

export const preexistingItems = (p: Preexisting) => PREEXISTING.filter((x) => p[x.key]).map((x) => x.label);

/** One-line summary for cards. */
export function preexistingSummary(p: Preexisting | null) {
  if (!p) return 'Driver hasn’t said yet';
  const items = preexistingItems(p);
  return items.length ? `Already wrong: ${items.join(', ').toLowerCase()}` : 'Driver says nothing was wrong before';
}

export function PreexistingList({ p, onNavy }: { p: Preexisting; onNavy?: boolean }) {
  const fg = onNavy ? colors.cream : colors.ink;
  const items = PREEXISTING.filter((x) => p[x.key]);
  return (
    <View style={{ gap: 6 }}>
      {items.length ? (
        items.map((x) => (
          <Row key={x.key} gap={8}>
            <Icon name={x.icon} size={16} color={onNavy ? colors.cream : colors.brick} />
            <Text style={[styles.body, { color: fg }]}>{x.label}</Text>
          </Row>
        ))
      ) : (
        <Row gap={8}>
          <Icon name="check-circle-outline" size={16} color={fg} />
          <Text style={[styles.body, { color: fg }]}>Nothing was wrong before the job</Text>
        </Row>
      )}
      {p.note ? <Text style={[styles.fine, onNavy && { color: colors.mutedOnNavy }]}>“{p.note}”</Text> : null}
    </View>
  );
}

const NONE: Preexisting = { checkEngine: false, warningLights: false, leak: false, recentWork: false, note: null };

/** Driver: "Anything already wrong?" before the mechanic starts. Editable until the job starts. */
export function SignOffCard({ job, onSaved }: { job: JobRequest; onSaved: () => void }) {
  const editable = job.status === 'accepted';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Preexisting>(job.preexisting ?? NONE);
  const [busy, setBusy] = useState<'none' | 'save' | null>(null);
  const first = (job.acceptedName ?? 'your mechanic').split(' ')[0];

  const save = async (p: Preexisting, which: 'none' | 'save') => {
    setBusy(which);
    try {
      await signOff(job.id, p);
      setEditing(false);
      onSaved();
    } catch (e) {
      notify('Could not save', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  if (job.preexisting && !editing) {
    return (
      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Label>Before the job, you said</Label>
          {editable ? (
            <Pressable
              hitSlop={8}
              onPress={() => {
                setDraft(job.preexisting ?? NONE);
                setEditing(true);
              }}
            >
              <Text style={styles.link}>EDIT</Text>
            </Pressable>
          ) : null}
        </Row>
        <PreexistingList p={job.preexisting} />
        <Text style={styles.fine}>{first} sees this before starting, so nobody is blamed for what was already there.</Text>
      </Card>
    );
  }
  if (!editable) return null;

  return (
    <Card style={[{ gap: 12 }, styles.ask]}>
      <View style={{ gap: 4 }}>
        <Text style={styles.askTitle}>ANYTHING ALREADY WRONG?</Text>
        <Text style={styles.fine}>Tell {first} before they start. It protects you both if something shows up later.</Text>
      </View>
      <Button title="None of these" icon="check" variant="navy" loading={busy === 'none'} disabled={!!busy} onPress={() => save(NONE, 'none')} />
      <View style={{ gap: 8 }}>
        {PREEXISTING.map((x) => {
          const on = draft[x.key];
          return (
            <Pressable
              key={x.key}
              onPress={() => setDraft({ ...draft, [x.key]: !on })}
              style={[styles.toggle, on && styles.toggleOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <Icon name={x.icon} size={18} color={on ? colors.cream : colors.ink} />
              <Text style={[styles.toggleText, on && { color: colors.cream }]}>{x.label}</Text>
              <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={on ? colors.cream : colors.muted} />
            </Pressable>
          );
        })}
      </View>
      <Field placeholder="Anything else? (optional)" value={draft.note ?? ''} onChangeText={(note) => setDraft({ ...draft, note: note || null })} />
      <Button
        title="Save"
        variant="outline"
        loading={busy === 'save'}
        disabled={!!busy || !PREEXISTING.some((x) => draft[x.key]) && !draft.note}
        onPress={() => save(draft, 'save')}
      />
    </Card>
  );
}

// ---------- photos ----------

export function PhotoTile({ photo, label, hint }: { photo?: JobPhoto; label: string; hint?: string }) {
  return (
    <View style={styles.tile}>
      {photo?.url ? (
        <Image source={{ uri: photo.url }} style={styles.tileImg} resizeMode="cover" />
      ) : (
        <View style={[styles.tileImg, styles.tileEmpty]}>
          <Icon name="camera-off-outline" size={22} color={colors.muted} />
        </View>
      )}
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.tileTime} numberOfLines={1}>
        {photo ? fmtStamp(photo.takenAt) : (hint ?? 'Not taken')}
      </Text>
    </View>
  );
}

const SLOT_ORDER = Object.keys(SLOT_META);

/** Before and after photos for a job, each with its timestamp. */
export function ProofPhotos({ photos, service, kinds = ['before', 'after'] }: { photos: JobPhoto[]; service: ServiceId; kinds?: ('before' | 'after')[] }) {
  return (
    <>
      {kinds.map((kind) => {
        const mine = photos.filter((p) => p.kind === kind);
        const latest: Record<string, JobPhoto> = {};
        for (const p of mine) latest[p.slot] = p;
        const slots = Object.keys(latest).sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b));
        if (!slots.length) return null;
        return (
          <View key={kind} style={{ gap: 8 }}>
            <Text style={styles.kicker}>{kind === 'before' ? 'BEFORE' : 'AFTER'}</Text>
            <View style={styles.grid}>
              {slots.map((slot) => (
                <PhotoTile key={slot} photo={latest[slot]} label={slot === 'main_part' ? slotHint(service, slot) : (SLOT_META[slot]?.label ?? slot)} />
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}

export function PhotoStrip({ photos }: { photos: JobPhoto[] }) {
  if (!photos.length) return null;
  return (
    <View style={styles.grid}>
      {photos.map((p, i) => (
        <PhotoTile key={p.id} photo={p} label={`Photo ${i + 1}`} />
      ))}
    </View>
  );
}

/**
 * Camera / library picker. iOS uses the native sheet; Android and web get the brand sheet.
 * Render `sheet` once in the screen.
 */
export function usePhotoPicker() {
  const [pending, setPending] = useState<((uri: string) => void) | null>(null);
  const pickInto = async (from: PhotoSource, onPicked: (uri: string) => void) => {
    try {
      const uri = await pickMedia('images', from === 'camera' ? 'camera' : 'library');
      if (uri) onPicked(uri);
    } catch (e) {
      notify('Could not add the photo', e instanceof Error ? e.message : 'Try another option.');
    }
  };
  const ask = (onPicked: (uri: string) => void) => {
    if (!showPhotoSourceSheetIOS((from) => pickInto(from, onPicked))) setPending(() => onPicked);
  };
  const sheet: ReactNode = (
    <ActionSheet
      visible={pending !== null}
      title="Add photo"
      onClose={() => setPending(null)}
      options={[
        { label: 'Take photo', icon: 'camera-outline', onPress: () => pending && pickInto('camera', pending) },
        { label: 'Photo library', icon: 'image-outline', onPress: () => pending && pickInto('library', pending) },
      ]}
    />
  );
  return { ask, sheet };
}

// ---------- reports ----------

const STATUS_TEXT: Record<JobReport['status'], { label: string; tone: 'brick' | 'cream' | 'navy' }> = {
  reported: { label: 'WAITING ON MECHANIC', tone: 'cream' },
  responded: { label: 'MECHANIC RESPONDED', tone: 'cream' },
  fixed: { label: 'FIXED', tone: 'navy' },
  unresolved: { label: 'UNRESOLVED', tone: 'brick' },
};

const outcomeText = (o: NonNullable<JobReport['outcome']>, who: string) =>
  o === 'declined' ? `${who} declined to fix it.` : o === 'no_response' ? `${who} didn’t respond within 48 hours.` : 'The driver says it still isn’t fixed.';

export function ReportStatusPill({ status }: { status: JobReport['status'] }) {
  const s = STATUS_TEXT[status];
  const bg = s.tone === 'brick' ? colors.brick : s.tone === 'navy' ? colors.ink : colors.creamDeep;
  const fg = s.tone === 'cream' ? colors.ink : colors.cream;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color: fg }]}>{s.label}</Text>
    </View>
  );
}

/** The report, the mechanic's response, and where it stands. Actions go in `children`. */
export function ReportThread({
  report,
  photos,
  mechanicName,
  viewer = 'driver',
  children,
}: {
  report: JobReport;
  photos: JobPhoto[];
  mechanicName: string;
  viewer?: 'driver' | 'mechanic';
  children?: ReactNode;
}) {
  const me = viewer === 'mechanic';
  const first = mechanicName.split(' ')[0];
  const who = me ? 'You' : first;
  const reportPhotos = photos.filter((p) => p.kind === 'report');
  const responsePhotos = photos.filter((p) => p.kind === 'response');
  return (
    <Card style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label>Problem report</Label>
        <ReportStatusPill status={report.status} />
      </Row>
      <View style={{ gap: 6 }}>
        <Text style={styles.title}>{reasonLabel(report.reason)}</Text>
        {report.note ? <Text style={styles.body}>{report.note}</Text> : null}
        <Text style={styles.fine}>Reported {fmtStamp(report.createdAt)}</Text>
        <PhotoStrip photos={reportPhotos} />
      </View>

      {report.response ? (
        <View style={styles.response}>
          <Text style={styles.kicker}>{me ? 'YOUR' : `${first.toUpperCase()}’S`} RESPONSE</Text>
          <Text style={styles.body}>{report.response}</Text>
          {report.respondedAt ? <Text style={styles.fine}>{fmtStamp(report.respondedAt)}</Text> : null}
          <PhotoStrip photos={responsePhotos} />
        </View>
      ) : null}

      {report.status === 'reported' ? (
        <Row gap={6}>
          <Icon name="timer-sand" size={15} color={colors.ink} />
          <Text style={styles.body}>
            {who} {me ? 'have' : 'has'} until {fmtStamp(report.respondBy)} to respond ({timeLeft(report.respondBy)}).{me ? ' No response counts as unresolved.' : ''}
          </Text>
        </Row>
      ) : null}
      {report.status === 'responded' ? (
        <Text style={styles.body}>{me ? 'Waiting for the driver to confirm it’s fixed.' : `Is it fixed? Let ${first} know.`}</Text>
      ) : null}
      {report.status === 'fixed' ? <Text style={styles.body}>Fixed and confirmed by the driver. This doesn’t count against {me ? 'you' : first}.</Text> : null}
      {report.status === 'unresolved' && report.outcome ? (
        <Text style={styles.body}>
          {outcomeText(report.outcome, who)} It shows on {me ? 'your' : `${first}’s`} public record.
        </Text>
      ) : null}
      {children}
    </Card>
  );
}

/** DEMO ONLY: skip the mechanic's 48 hours to show what happens when nobody responds. */
export function FastForward({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  return (
    <View style={styles.demo}>
      <Text style={styles.kicker}>DEMO</Text>
      <Button title="Skip 48 hours" variant="ghost" icon="fast-forward" small loading={busy} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line, borderRadius: radius.md, paddingLeft: space.md },
  statBig: { fontFamily: fonts.extrabold, fontSize: 18 },
  statSmall: { fontFamily: fonts.medium, fontSize: 11, textAlign: 'center' },
  link: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8, color: colors.brick },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  body: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, color: colors.muted },
  kicker: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1, color: colors.muted },
  warn: { flexDirection: 'row', gap: 8, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: space.md, borderLeftWidth: 3, borderLeftColor: colors.brick },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink },
  ask: { borderWidth: 2, borderColor: colors.ink },
  askTitle: { fontFamily: fonts.display, fontSize: 15, color: colors.ink },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 48 },
  toggleOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  toggleText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '47%', gap: 3 },
  tileImg: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.surface },
  tileEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line },
  tileLabel: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.ink },
  tileTime: { fontFamily: fonts.medium, fontSize: 11, color: colors.muted },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, height: 24, justifyContent: 'center' },
  pillText: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8 },
  response: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, gap: 6 },
});
