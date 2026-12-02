import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../../components/layout';
import { ASE_CERTS, isPdf, pickFile, pickMedia, showPhotoSourceSheetIOS, STATE_CERTS, StepHeader, type PhotoSource } from '../../components/onboarding';
import { ActionSheet } from '../../components/sheet';
import { Banner, Button, Card, Icon, Label, Row, type IconName } from '../../components/ui';
import { submitVerification, uploadCredential } from '../../lib/verification';
import { ME_ID, useStore } from '../../store';
import { errText, notify } from '../../lib/notify';
import { colors, fonts, radius, space } from '../../theme';

export default function Evidence() {
  const submit = useStore((s) => s.submitEvidence);
  const me = useStore((s) => s.revivors.find((r) => r.id === ME_ID));
  const [sending, setSending] = useState(false);
  const [idFront, setIdFront] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [certs, setCerts] = useState<{ name: string; fileName: string; uri: string }[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [certSheet, setCertSheet] = useState(false);
  const [stateCert, setStateCert] = useState<{ name: string; fileName: string; uri: string } | null>(null);
  const [stateSheet, setStateSheet] = useState(false);
  // Where the next photo goes. Non-null opens the brand source sheet (Android and web; iOS uses the native one).
  const [photoFor, setPhotoFor] = useState<{ onPicked: (uri: string) => void; allowPdf: boolean } | null>(null);

  const ok = !!idFront && !!selfie && certs.length >= 1 && photos.length >= 1;

  const pickInto = async (from: PhotoSource, onPicked: (uri: string) => void, allowPdf: boolean) => {
    try {
      const uri = from === 'files' ? await pickFile(allowPdf) : await pickMedia('images', from);
      if (uri) onPicked(uri);
    } catch (e) {
      notify('Couldn’t add the photo', errText(e));
    }
  };

  // allowPdf: scanned IDs and certificates often come as PDFs from the Files app.
  const askPhoto = (onPicked: (uri: string) => void, allowPdf = false) => {
    if (!showPhotoSourceSheetIOS((from) => pickInto(from, onPicked, allowPdf))) setPhotoFor({ onPicked, allowPdf });
  };

  const addStateCert = (name: string) =>
    askPhoto((uri) => setStateCert({ name, uri, fileName: `${name.replace(/[^A-Za-z0-9]+/g, '_')}.${isPdf(uri) ? 'pdf' : 'jpg'}` }), true);

  const addCert = (name: string) =>
    askPhoto((uri) => setCerts((cs) => [...cs, { name, uri, fileName: `${name.replace(/[^A-Za-z0-9]+/g, '_')}.${isPdf(uri) ? 'pdf' : 'jpg'}` }]), true);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Become a mechanic" back />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 40 }}>
        <StepHeader
          step={2}
          total={2}
          title="Get verified"
          body="The REVO team checks these by hand, usually within 2 days."
        />

        <Section title="Identity" requirement="Required" icon="card-account-details-outline">
          <UploadRow label="Photo of your driver's license or state ID" done={!!idFront} uri={idFront} onPress={() => askPhoto(setIdFront, true)} />
          <UploadRow label="A selfie, so we can match your face to the ID" done={!!selfie} uri={selfie} onPress={() => askPhoto(setSelfie)} />
        </Section>

        <Section title="ASE certification" requirement="Required · at least one" icon="certificate-outline">
          {certs.map((c, i) => (
            <Row key={i} gap={12} style={styles.fileRow}>
              <Thumb uri={c.uri} />
              <View style={{ flex: 1 }}>
                <Text style={styles.fileName}>{c.name}</Text>
                <Text style={styles.hint}>Uploaded · REVO will review</Text>
              </View>
              <Pressable onPress={() => setCerts(certs.filter((_, j) => j !== i))} hitSlop={16} accessibilityLabel="Remove">
                <Icon name="close" size={18} color={colors.muted} />
              </Pressable>
            </Row>
          ))}
          <Button title="Add ASE certificate" variant="outline" icon="plus" small onPress={() => setCertSheet(true)} />
          <Text style={styles.hint}>A photo or scan of the certificate. The name on it must match your ID.</Text>
        </Section>

        <Section title="Michigan mechanic license" requirement="Optional" icon="card-bulleted-outline">
          {stateCert ? (
            <Row gap={12} style={styles.fileRow}>
              <Thumb uri={stateCert.uri} />
              <View style={{ flex: 1 }}>
                <Text style={styles.fileName}>{stateCert.name}</Text>
                <Text style={styles.hint}>Uploaded · REVO will review</Text>
              </View>
              <Pressable onPress={() => setStateCert(null)} hitSlop={16} accessibilityLabel="Remove">
                <Icon name="close" size={18} color={colors.muted} />
              </Pressable>
            </Row>
          ) : (
            <Button title="Add state certificate" variant="outline" icon="plus" small onPress={() => setStateSheet(true)} />
          )}
        </Section>

        <Section title="Photos of your work" requirement="Required · at least 1" icon="image-multiple-outline">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((u, i) => (
              <Pressable key={i} onPress={() => setPhotos(photos.filter((_, j) => j !== i))}>
                <Image source={{ uri: u }} style={styles.photo} />
                <View style={styles.remove}>
                  <Icon name="close" size={12} color={colors.cream} />
                </View>
              </Pressable>
            ))}
            {photos.length < 6 ? (
              <Pressable
                onPress={() => askPhoto((u) => setPhotos((ps) => [...ps, u]))}
                style={[styles.photo, styles.addPhoto]}
                testID="add-photo"
                accessibilityLabel="Add work photo"
              >
                <Icon name="plus" size={26} color={colors.ink} />
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.hint}>Before and after shots of real jobs work best. No customer plates or faces.</Text>
        </Section>

        <Banner icon="lock-outline" tone="cream" text="Only the REVO team sees your ID and selfie." />
      </ScrollView>
      <StickyFooter>
        <Button
          title={sending ? 'Uploading...' : 'Submit for review'}
          disabled={!ok}
          loading={sending}
          onPress={async () => {
            if (!idFront || !selfie || !me) return;
            setSending(true);
            try {
              await submitVerification({
                idPhotoUri: idFront,
                selfieUri: selfie,
                aseCertificates: certs.map(({ name, uri }) => ({ name, uri })),
                workPhotoUris: photos,
              });
              if (stateCert) await uploadCredential('state', stateCert.name, stateCert.uri);
              submit({
                idUploaded: true,
                aseCertificates: certs.map(({ name, fileName }) => ({ name, fileName })),
                stateCertificate: stateCert ? { name: stateCert.name, fileName: stateCert.fileName } : undefined,
                workPhotos: photos,
                introVideo: false,
              });
              notify('You’re in the queue. We usually check within 2 days');
              router.replace('/revivor');
            } catch (e) {
              notify('Couldn’t submit', errText(e));
            } finally {
              setSending(false);
            }
          }}
        />
      </StickyFooter>

      <ActionSheet
        visible={certSheet}
        title="Add ASE certificate"
        message="Which ASE certification is it?"
        onClose={() => setCertSheet(false)}
        options={ASE_CERTS.map((label) => ({ label, onPress: () => addCert(label) }))}
      />

      <ActionSheet
        visible={stateSheet}
        title="Add state certificate"
        message="Which Michigan certification is it?"
        onClose={() => setStateSheet(false)}
        options={STATE_CERTS.map((label) => ({ label, onPress: () => addStateCert(label) }))}
      />

      <ActionSheet
        visible={photoFor !== null}
        title="Add photo"
        onClose={() => setPhotoFor(null)}
        options={[
          { label: 'Take photo', icon: 'camera-outline', onPress: () => photoFor && pickInto('camera', photoFor.onPicked, photoFor.allowPdf) },
          { label: 'Photo library', icon: 'image-outline', onPress: () => photoFor && pickInto('library', photoFor.onPicked, photoFor.allowPdf) },
          { label: 'Choose file', icon: 'file-document-outline', onPress: () => photoFor && pickInto('files', photoFor.onPicked, photoFor.allowPdf) },
        ]}
      />
    </View>
  );
}

function Section({ title, requirement, icon, children }: { title: string; requirement: string; icon: IconName; children: React.ReactNode }) {
  return (
    <Card style={{ gap: 12 }}>
      <Row gap={10}>
        <Icon name={icon} size={22} color={colors.brick} />
        <View style={{ flex: 1 }}>
          <Text style={styles.secTitle}>{title}</Text>
          <Label style={{ fontSize: 10 }}>{requirement}</Label>
        </View>
      </Row>
      {children}
    </Card>
  );
}

/** Image preview, or a PDF icon for scanned documents. */
function Thumb({ uri }: { uri: string }) {
  if (!isPdf(uri)) return <Image source={{ uri }} style={styles.thumb} />;
  return (
    <View style={[styles.thumb, { backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }]}>
      <Icon name="file-pdf-box" size={26} color={colors.brick} />
    </View>
  );
}

function UploadRow({ label, done, uri, onPress }: { label: string; done: boolean; uri?: string | null; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fileRow, pressed && { opacity: 0.8 }]}>
      {uri ? (
        <Thumb uri={uri} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: done ? colors.ink : colors.creamDeep, alignItems: 'center', justifyContent: 'center' }]}>
          <Icon name={done ? 'check-bold' : 'upload'} size={20} color={done ? colors.cream : colors.ink} />
        </View>
      )}
      <Text style={[styles.fileName, { flex: 1 }]}>{label}</Text>
      <Icon name={done ? 'check-circle' : 'chevron-right'} size={20} color={done ? colors.ink : colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  secTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: 10 },
  thumb: { width: 44, height: 44, borderRadius: radius.sm },
  fileName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  hint: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, lineHeight: 17 },
  photo: { width: 74, height: 74, borderRadius: radius.md },
  addPhoto: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
});
