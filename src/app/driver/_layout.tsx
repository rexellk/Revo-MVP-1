import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { TabBar } from '../../components/layout';
import { useLoadMyName } from '../../lib/me';
import { convsFor, useStore } from '../../store';

export default function DriverTabs() {
  const unread = useStore((s) => convsFor(s.conversations, 'driver').filter((c) => c.unread > 0).length);
  const setRole = useStore((s) => s.setRole);
  useLoadMyName();
  useEffect(() => setRole('driver'), [setRole]);
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} badges={{ messages: unread }} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="jobs" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
