import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopBar } from '../../components/layout';
import { TrackRecordCard, useTrackRecord } from '../../components/proof';
import { CHECK_META, StatusPill } from '../../components/trust';
import { Avatar, Banner, Button, Card, Divider, Icon, Label, ListItem, Row } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import { logOut } from '../../lib/session';
import { fetchMyRevivor } from '../../lib/verification';
import { ME_ID, priceText, sortChecks, useStore } from '../../store';
import { colors, fonts, space } from '../../theme';

export default function MechanicProfile() {
  const me = useStore((s) => s.revivors.find((r) => r.id === ME_ID));
  const submitted = useStore((s) => s.meSubmitted);
  const hydrateMe = useStore((s) => s.hydrateMe);
  const setRole = useStore((s) => s.setRole);
  const record = useTrackRecord({ me: true });
  const [note, setNote] = useState<string | null>(null);

  // Picks up the REVO team's latest decision each time this opens.
  useFocusEffect(
    useCallback(() => {
      fetchMyRevivor()
        .then((mine) => {
          if (!mine) return;
          hydrateMe(mine);
          setNote(mine.submission?.reviewerNote ?? null);
        })
        .catch(() => {}); // keep showing what we have
    }, [hydrateMe]),
  );

  if (!me) return null; // the tab layout loads the profile first
  const state = me.verifications.find((v) => v.type === 'state');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Profile" />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: space.sm }}>
          <Avatar initials={me.initials} tone={me.avatarTone} uri={me.photoUri} size={92} />
          <Text style={styles.name}>{me.name}</Text>
          <Text style={styles.sub}>
            {me.area} · {me.yearsExperience} years
          </Text>
        </View>

        {!submitted ? (
          <Card style={{ gap: 12 }}>
            <Text style={styles.title}>Finish getting verified</Text>
            <Text style={styles.sub}>Add your ID and ASE certificate to start seeing jobs.</Text>
            <Button title="Continue" onPress={() => router.push('/onboarding/evidence')} />
          </Card>
        ) : null}
        {note ? <Banner icon="information-outline" tone="cream" text={note} /> : null}

        {record ? <TrackRecordCard record={record} title="Your track record" /> : null}

        <Card style={{ gap: 4 }}>
          <Label>Your services</Label>
          {me.listings.map((l, i) => (
            <View key={l.id}>
              {i ? <Divider /> : null}
              <ListItem
                icon={SERVICES[l.service].icon as never}
                title={SERVICES[l.service].name}
                subtitle={priceText(l)}
                onPress={() => router.push({ pathname: '/listing/new', params: { service: l.service } })}
              />
            </View>
          ))}
          <Button title="Add a service" variant="outline" small onPress={() => router.push('/listing/new')} style={{ marginTop: 8 }} />
        </Card>

        <Card style={{ gap: 4 }}>
          <Label>Checked by the REVO team</Label>
          {sortChecks(me.verifications)
            .filter((v) => v.type !== 'phone')
            .map((v, i) => (
              <View key={i}>
                {i ? <Divider /> : null}
                <Row gap={12} style={{ paddingVertical: 12 }}>
                  <Icon name={CHECK_META[v.type].icon} size={22} color={colors.brick} />
                  <Text style={[styles.title, { flex: 1 }]}>{CHECK_META[v.type].title}</Text>
                  <StatusPill status={v.status} />
                </Row>
              </View>
            ))}
          {state?.status === 'not_started' ? (
            <Button title="Add state certificate" variant="outline" small onPress={() => router.push({ pathname: '/credential-upload', params: { kind: 'state' } })} />
          ) : null}
        </Card>

        <Card style={{ padding: 0 }}>
          <ListItem icon="account-eye-outline" title="See what drivers see" onPress={() => router.push({ pathname: '/revivors/[id]', params: { id: ME_ID, preview: '1' } })} />
          <Divider />
          <ListItem icon="scale-balance" title="How REVO keeps it fair" onPress={() => router.push('/fair')} />
          <Divider />
          <ListItem
            icon="car-outline"
            title="Switch to driver"
            onPress={() => {
              setRole('driver');
              router.replace('/driver');
            }}
          />
        </Card>
        <Card style={{ padding: 0 }}>
          <ListItem icon="logout" title="Log out" danger onPress={logOut} />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  sub: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.muted },
  title: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
});
