import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { StickyFooter, TopBar } from '../../components/layout';
import { usePhotoPicker } from '../../components/proof';
import { carText } from '../../components/requests';
import { Banner, Button, Field, Icon, Label } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import type { JobRequest, ReportReason } from '../../data/types';
import { notify } from '../../lib/notify';
import { fetchRequest } from '../../lib/requests';
import { REPORT_REASONS, reportProblem } from '../../lib/trust';
import { colors, fonts, radius, space } from '../../theme';

const MAX_PHOTOS = 5;

/** Driver: report a problem with a finished job. It goes to the mechanic first, with 48 hours to respond. */
export default function ReportProblem() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const [job, setJob] = useState<JobRequest | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const picker = usePhotoPicker();

  useFocusEffect(
    useCallback(() => {
      fetchRequest(jobId)
        .then(setJob)
        .catch(() => {});
    }, [jobId]),
  );

  const first = (job?.acceptedName ?? 'your mechanic').split(' ')[0];
  const ready = !!reason && note.trim().length > 0;

  const send = async () => {
    if (!reason) return;
    setSending(true);
    try {
      await reportProblem(jobId, reason, note.trim(), photos);
      track('problem_reported', { reason, photos: photos.length });
      router.back();
    } catch (e) {
      notify('Could not send your report', e instanceof Error ? e.message : 'Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar
        title="Report a problem"
        subtitle={job ? `${SERVICES[job.service].short} · ${carText(job)} · ${job.acceptedName}` : undefined}
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Banner
          icon="account-wrench-outline"
          tone="cream"
          text={`This goes to ${first} first. They have 48 hours to respond and make it right. If it isn’t fixed, it shows on their public record.`}
        />

        <View style={{ gap: 10 }}>
          <Label>1. What’s wrong?</Label>
          {REPORT_REASONS.map((r) => {
            const on = reason === r.id;
            return (
              <Pressable
                key={r.id}
                onPress={() => setReason(r.id)}
                style={[styles.option, on && styles.optionOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <Icon name={on ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={on ? colors.cream : colors.ink} />
                <Text style={[styles.optionText, on && { color: colors.cream }]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 10 }}>
          <Label>2. What happened?</Label>
          <Field
            multiline
            placeholder="e.g. Saw a few drops under the car the next morning, near where the oil was changed."
            value={note}
            onChangeText={setNote}
          />
        </View>

        <View style={{ gap: 10 }}>
          <Label>3. Photos (optional)</Label>
          <View style={styles.grid}>
            {photos.map((uri) => (
              <View key={uri} style={styles.thumb}>
                <Image source={{ uri }} style={StyleSheet.absoluteFill} />
                <Pressable style={styles.remove} onPress={() => setPhotos(photos.filter((x) => x !== uri))} hitSlop={8} accessibilityLabel="Remove photo">
                  <Icon name="close" size={14} color={colors.cream} />
                </Pressable>
              </View>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <Pressable style={[styles.thumb, styles.add]} onPress={() => picker.ask((uri) => setPhotos((p) => [...p, uri]))} accessibilityLabel="Add photo">
                <Icon name="camera-plus-outline" size={24} color={colors.ink} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <Text style={styles.fine}>REVO connects you with mechanics and does not cover repair costs. Your report and photos are only shared with {first}.</Text>
      </ScrollView>
      <StickyFooter>
        <Button title={`Send to ${first}`} icon="send" disabled={!ready} loading={sending} onPress={send} />
      </StickyFooter>
      {picker.sheet}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.md, paddingHorizontal: space.md, height: 48 },
  optionOn: { backgroundColor: colors.ink },
  optionText: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: { width: 84, height: 84, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18, color: colors.muted },
});
