import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text } from 'react-native';
import { colors, fonts, radius, space } from '../theme';
import { Icon } from './ui';

const HOLD_MS = 2200;
// The native driver doesn't exist on web.
const native = Platform.OS !== 'web';

export interface SuccessMessage {
  title: string;
  body: string;
}

/**
 * A checkmark that pops in, then fades on its own. It never blocks taps, is read aloud by screen
 * readers, and only fades (no pop) when the phone's Reduce Motion setting is on.
 * Give it a new `key` per message.
 */
export function Success({ message, onDone }: { message: SuccessMessage; onDone: () => void }) {
  const [fade] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.announceForAccessibility(`${message.title}. ${message.body}`);
    const run = (reduce: boolean) => {
      if (!live) return;
      if (reduce) pop.setValue(1);
      Animated.sequence([
        Animated.parallel([
          Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: native }),
          ...(reduce ? [] : [Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native })]),
        ]),
        Animated.delay(HOLD_MS),
        Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: native }),
      ]).start(({ finished }) => {
        if (finished && live) done.current();
      });
    };
    AccessibilityInfo.isReduceMotionEnabled().then(run, () => run(false));
    return () => {
      live = false;
      fade.stopAnimation();
      pop.stopAnimation();
    };
  }, [fade, pop, message]);

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { opacity: fade }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={styles.card}>
        <Animated.View style={[styles.circle, { transform: [{ scale: pop }] }]}>
          <Icon name="check-bold" size={40} color={colors.brick} />
        </Animated.View>
        <Text style={styles.title}>{message.title}</Text>
        <Text style={styles.body}>{message.body}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: space.xxl, backgroundColor: colors.overlay },
  card: { alignItems: 'center', gap: 12, backgroundColor: colors.navy, borderRadius: radius.xl, paddingVertical: space.xxl, paddingHorizontal: space.xl, width: '100%', maxWidth: 320 },
  circle: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontFamily: fonts.bold, fontSize: 22, color: colors.cream, textAlign: 'center' },
  body: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 22, color: colors.mutedOnNavy, textAlign: 'center' },
});
