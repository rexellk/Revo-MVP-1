import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '../lib/notify';
import { goBack } from '../lib/nav';
import { useStore } from '../store';
import { colors, fonts, radius, space } from '../theme';
import { Button, EmptyState, Icon, Row, Wordmark, type IconName } from './ui';

export function Screen({
  children,
  scroll = true,
  style,
  contentStyle,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: ReactNode;
}) {
  return (
    <View style={[{ flex: 1, backgroundColor: colors.bg }, style]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ padding: space.lg, gap: space.lg, paddingBottom: 40 }, contentStyle]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
      {footer}
    </View>
  );
}

/** Plain top bar. Long-press the title to show or hide demo-only controls. */
export function TopBar({
  title,
  subtitle,
  back,
  showWordmark,
  close,
  right,
}: {
  title?: string;
  subtitle?: string;
  back?: boolean;
  showWordmark?: boolean;
  /** X on the right, for pop-up screens. */
  close?: boolean;
  right?: ReactNode;
}) {
  const toggleDemo = useStore((s) => s.toggleDemoTools);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.topBar, { paddingTop: close && Platform.OS === 'ios' ? 18 : insets.top + 10 }]}>
      <Row style={{ justifyContent: 'space-between', minHeight: 36 }}>
        <Row gap={10} style={{ flex: 1 }}>
          {back ? (
            <Pressable onPress={goBack} style={styles.tap} accessibilityRole="button" accessibilityLabel="Back">
              <Icon name="chevron-left" size={28} />
            </Pressable>
          ) : null}
          {showWordmark ? <Wordmark height={22} /> : null}
          {title ? (
            <Pressable style={{ flex: 1 }} onLongPress={toggleDemo} delayLongPress={1200}>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </Pressable>
          ) : null}
        </Row>
        {right}
        {close ? (
          <Pressable onPress={goBack} style={[styles.tap, { alignItems: 'flex-end' }]} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        ) : null}
      </Row>
    </View>
  );
}

const TAB_META: Record<string, { label: string; icon: IconName; iconOn: IconName }> = {
  index: { label: 'Home', icon: 'home-outline', iconOn: 'home' },
  board: { label: 'Board', icon: 'clipboard-list-outline', iconOn: 'clipboard-list' },
  messages: { label: 'Messages', icon: 'message-outline', iconOn: 'message' },
  jobs: { label: 'Jobs', icon: 'wrench-outline', iconOn: 'wrench' },
  profile: { label: 'Profile', icon: 'account-outline', iconOn: 'account' },
};

/** Bottom bar matching the mockups: white, ink top rule, uppercase labels, brick active state. */
export function TabBar({ state, emitter, navigateToTab, badges, board }: BottomTabBarProps & { badges?: Record<string, number>; board?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, i) => {
        const meta = TAB_META[board && route.name === 'index' ? 'board' : route.name];
        if (!meta) return null;
        const focused = state.index === i;
        const color = focused ? colors.brick : colors.muted;
        const badge = badges?.[route.name] ?? 0;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.tab}
          >
            <View>
              <Icon name={focused ? meta.iconOn : meta.icon} size={24} color={color} />
              {badge ? (
                <View style={styles.dot}>
                  <Text style={styles.dotText}>{badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.tabLabel, { color }]}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StickyFooter({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>{children}</View>;
}

/** Brief message above the bottom of the screen. Also rendered inside pop-up screens, which cover the root one. */
export function ToastHost() {
  const text = useToast((s) => s.text);
  const insets = useSafeAreaInsets();
  if (!text) return null;
  return (
    <View pointerEvents="none" style={[styles.toastWrap, { bottom: Math.max(insets.bottom, 12) + 84 }]}>
      <Text style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite">
        {text}
      </Text>
    </View>
  );
}

/** A screen whose item is gone: says so and gives a way back. */
export function Missing({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar back title="" />
      <EmptyState icon="file-question-outline" title={title} body={body}>
        <Button title="Go back" variant="outline" small onPress={goBack} style={{ marginTop: 8 }} />
      </EmptyState>
    </View>
  );
}

/** What went wrong, with a way to try again. */
export function ErrorCard({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <View style={styles.error}>
      <Text style={styles.errorText}>{text}</Text>
      <Button title="Try again" variant="outline" small onPress={onRetry} />
    </View>
  );
}

/** Grey placeholder cards while a list loads. */
export function Skeleton({ count = 2 }: { count?: number }) {
  return (
    <View style={{ gap: space.md }} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.skel}>
          <View style={[styles.skelLine, { width: '60%' }]} />
          <View style={[styles.skelLine, { width: '85%' }]} />
          <View style={[styles.skelLine, { width: '40%' }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tap: { width: 44, height: 44, justifyContent: 'center', marginVertical: -6 },
  toastWrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center', zIndex: 100 },
  toast: { backgroundColor: colors.ink, color: colors.cream, fontFamily: fonts.semibold, fontSize: 14.5, lineHeight: 20, paddingHorizontal: 18, paddingVertical: 12, borderRadius: radius.lg, overflow: 'hidden', textAlign: 'center' },
  error: { backgroundColor: colors.creamDeep, borderRadius: radius.lg, padding: space.lg, gap: 12 },
  errorText: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  skel: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: 12 },
  skelLine: { height: 12, borderRadius: 6, backgroundColor: colors.line },
  topBar: {
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    paddingBottom: 12,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  title: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  subtitle: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  tabLabel: { fontFamily: fonts.semibold, fontSize: 11.5 },
  dot: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.brick,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dotText: { fontFamily: fonts.bold, fontSize: 10, color: colors.cream },
  footer: {
    backgroundColor: colors.bg,
    paddingHorizontal: space.lg,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
});
