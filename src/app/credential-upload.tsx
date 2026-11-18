import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../components/layout';
import { ASE_CERTS, isPdf, pickFile, pickMedia, showPhotoSourceSheetIOS, STATE_CERTS, type PhotoSource } from '../components/onboarding';
import { ActionSheet } from '../components/sheet';
import { CHECK_META } from '../components/trust';
import { Banner, Button, Chip, Icon, Label } from '../components/ui';
import { uploadCredential, type CredentialKind } from '../lib/verification';
import { useStore } from '../store';
import { colors, fonts, radius, space } from '../theme';

/** Upload proof for one credential. It shows as Unconfirmed until the REVO team verifies it. */
export default function CredentialUpload() {
  const { kind = 'state' } = useLocalSearchParams<{ kind?: CredentialKind }>();
  const setMyCredential = useStore((s) => s.setMyCredential);
  const options = kind === 'state' ? STATE_CERTS : ASE_CERTS;
  const [name, setName] = useState(options[0]);
  const [uri, setUri] = useState<string | null>(null);
  const [fallbackSheet, setFallbackSheet] = useState(false);
  const [sending, setSending] = useState(false);

  const pickInto = async (from: PhotoSource) => {
    try {
      const u = from === 'files' ? await pickFile(true) : await pickMedia('images', from);
      if (u) setUri(u);
    } catch (e) {
      Alert.alert('Could not add the file', e instanceof Error ? e.message : 'Try another option.');
    }
  };
  const choose = () => {
    if (!showPhotoSourceSheetIOS(pickInto)) setFallbackSheet(true);
  };

  const submit = async () => {
    if (!uri) return;
    setSending(true);
    try {
      await uploadCredential(kind, name, uri);
      setMyCredential(kind, { type: kind, status: 'in_review', label: `${name}: REVO is checking it` });
      router.back();
    } catch (e) {
      Alert.alert('Could not upload', e instanceof Error ? e.message : 'Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar
        title="Upload proof"
        subtitle={CHECK_META[kind].title}
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 32 }}>
        <View style={{ gap: 10 }}>
          <Label>Which certification?</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.map((o) => (
              <Chip key={o} label={o} selected={name === o} onPress={() => setName(o)} />
            ))}
          </View>
        </View>

        <Pressable onPress={choose} style={({ pressed }) => [styles.upload, pressed && { opacity: 0.85 }]}>
          {uri && !isPdf(uri) ? (
            <Image source={{ uri }} style={styles.thumb} />
          ) : (
            <View style={[styles.thumb, { backgroundColor: uri ? colors.white : colors.creamDeep, alignItems: 'center', justifyContent: 'center' }]}>
              <Icon name={uri ? 'file-pdf-box' : 'upload'} size={26} color={uri ? colors.brick : colors.ink} />
            </View>
          )}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.uploadTitle}>{uri ? 'Certificate added' : 'Add a photo or PDF of the certificate'}</Text>
            <Text style={styles.hint}>The name on it must match your ID.</Text>
          </View>
          <Icon name={uri ? 'check-circle' : 'chevron-right'} size={22} color={uri ? colors.ink : colors.muted} />
        </Pressable>

        <Banner icon="lock-outline" tone="cream" text="Only the REVO team sees the document. Drivers see Unconfirmed until we check it, then Verified." />
      </ScrollView>
      <StickyFooter>
        <Button title={sending ? 'Uploading...' : 'Submit for review'} disabled={!uri} loading={sending} onPress={submit} />
      </StickyFooter>

      <ActionSheet
        visible={fallbackSheet}
        title="Add certificate"
        onClose={() => setFallbackSheet(false)}
        options={[
          { label: 'Take photo', icon: 'camera-outline', onPress: () => pickInto('camera') },
          { label: 'Photo library', icon: 'image-outline', onPress: () => pickInto('library') },
          { label: 'Choose file', icon: 'file-document-outline', onPress: () => pickInto('files') },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  upload: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: 12 },
  thumb: { width: 52, height: 52, borderRadius: radius.sm },
  uploadTitle: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.ink },
  hint: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
});
