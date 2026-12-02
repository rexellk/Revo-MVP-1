import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ErrorCard, TabBar } from '../../components/layout';
import { errText } from '../../lib/notify';
import { currentUserId } from '../../lib/requests';
import { fetchMyRevivor } from '../../lib/verification';
import { convsFor, ME_ID, useStore } from '../../store';
import { colors, space } from '../../theme';

export default function RevivorTabs() {
  const unread = useStore((s) => convsFor(s.conversations, 'revivor').filter((c) => c.unread > 0).length);
  const hasMe = useStore((s) => s.revivors.some((r) => r.id === ME_ID));
  const hydrateMe = useStore((s) => s.hydrateMe);
  const setRole = useStore((s) => s.setRole);
  const [state, setState] = useState<'loading' | 'none' | 'signedOut' | { error: string }>('loading');
  useEffect(() => setRole('revivor'), [setRole]);

  // After a page reload the profile isn't in memory yet: load it before showing the tabs.
  const load = useCallback(async () => {
    try {
      if (!(await currentUserId())) return setState('signedOut');
      const mine = await fetchMyRevivor();
      if (mine) hydrateMe(mine);
      else setState('none');
    } catch (e) {
      setState({ error: errText(e) });
    }
  }, [hydrateMe]);
  useEffect(() => {
    if (!hasMe) void Promise.resolve().then(load);
  }, [hasMe, load]);

  if (!hasMe) {
    if (state === 'signedOut') return <Redirect href="/" />;
    if (state === 'none') return <Redirect href="/onboarding" />;
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: space.lg, backgroundColor: colors.bg }}>
        {typeof state === 'object' ? <ErrorCard text={state.error} onRetry={load} /> : <ActivityIndicator color={colors.brick} />}
      </View>
    );
  }
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} board badges={{ messages: unread }} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="jobs" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
