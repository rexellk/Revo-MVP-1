import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, MarkTile, NavyGradient, Wordmark } from '../components/ui';
import { colors, fonts, space } from '../theme';

const mechanic = require('../../assets/brand/mechanic.png');

export default function Welcome() {
  const insets = useSafeAreaInsets();
  return (
    <NavyGradient style={{ flex: 1 }}>
      <StatusBar style="light" />
      <View style={[styles.wrap, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 20) }]}>
        <View style={{ alignItems: 'center', gap: 22 }}>
          <Wordmark height={40} color={colors.cream} />
          <MarkTile size={104} />
        </View>

        <View style={{ gap: 12 }}>
          <Text style={styles.headline}>Verified mechanics who come to you</Text>
          <Body onNavy muted style={{ textAlign: 'center', fontSize: 15.5 }}>
            Post what your car needs. We check every mechanic.
          </Body>
        </View>

        <View style={styles.illo}>
          <Image source={mechanic} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </View>

        <View style={{ gap: 12 }}>
          <Button title="Get my car serviced" onPress={() => router.push({ pathname: '/sign-in', params: { role: 'driver' } })} />
          <Button title="I’m a mechanic" variant="outlineCream" onPress={() => router.push({ pathname: '/sign-in', params: { role: 'revivor' } })} />
        </View>
      </View>
    </NavyGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: space.xl, justifyContent: 'space-between', gap: space.lg, maxWidth: 520, width: '100%', alignSelf: 'center' },
  headline: { fontFamily: fonts.display, fontSize: 24, lineHeight: 32, color: colors.cream, textAlign: 'center', letterSpacing: 0.5 },
  illo: { aspectRatio: 674 / 361, maxHeight: 200, alignSelf: 'center', width: '100%', borderRadius: 20, overflow: 'hidden', backgroundColor: '#151A45' },
});
