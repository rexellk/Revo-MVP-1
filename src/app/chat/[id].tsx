import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Missing } from '../../components/layout';
import { ActionSheet, type SheetOption } from '../../components/sheet';
import { Avatar, Icon, Row } from '../../components/ui';
import type { Message } from '../../data/types';
import { confirmAsk, toast } from '../../lib/notify';
import { goBack } from '../../lib/nav';
import { fmtTime, useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

/** Sample conversations, kept on this device. */
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const role = useStore((s) => s.role);
  const conv = useStore((s) => s.conversations.find((c) => c.id === id));
  const r = useStore((s) => s.revivors.find((x) => x.id === conv?.revivorId));
  const send = useStore((s) => s.sendMessage);
  const markRead = useStore((s) => s.markRead);
  const block = useStore((s) => s.blockConversation);
  const report = useStore((s) => s.report);
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [menu, setMenu] = useState<null | 'main' | 'report'>(null);

  useEffect(() => {
    if (id) markRead(id);
  }, [id, conv?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!conv || !r) return <Missing title="Chat not found" body="It may have been removed. Your other chats are in Messages." />;

  const otherName = role === 'driver' ? r.name : conv.driverName;
  const otherFirst = otherName.split(' ')[0];
  const initials = role === 'driver' ? r.initials : conv.driverName.split(' ').map((p) => p[0]).join('').slice(0, 2);

  const onSend = () => {
    const t = text.trim();
    if (!t) return;
    send(conv.id, role, t);
    setText('');
  };
  const onReport = (reason: string) => {
    report(conv.id, reason);
    toast('Thanks. The REVO team will take a look.');
  };
  const mainOptions: SheetOption[] = [
    { label: 'Report', icon: 'flag-outline', onPress: () => setMenu('report') },
    {
      label: `Block ${otherFirst}`,
      icon: 'account-cancel-outline',
      destructive: true,
      onPress: async () => {
        if (await confirmAsk(`Block ${otherFirst}?`, 'They won’t be able to message you.', 'Block')) block(conv.id);
      },
    },
  ];
  const reportOptions: SheetOption[] = [
    { label: 'Asked to pay or chat outside REVO', onPress: () => onReport('off_platform') },
    { label: 'Rude or unsafe', onPress: () => onReport('unsafe') },
    { label: 'Not who they say they are', onPress: () => onReport('identity') },
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Row gap={6}>
          <Pressable onPress={goBack} style={styles.tap} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="chevron-left" size={28} />
          </Pressable>
          <Pressable
            style={styles.person}
            disabled={role !== 'driver'}
            onPress={() => router.push(`/revivors/${r.id}`)}
            accessibilityRole="button"
          >
            <Avatar initials={initials} tone={role === 'driver' ? r.avatarTone : colors.navyRoyal} uri={role === 'driver' ? r.photoUri : undefined} size={40} />
            <Text style={styles.headerName} numberOfLines={1}>
              {otherName}
            </Text>
          </Pressable>
          <Pressable onPress={() => setMenu('main')} style={[styles.tap, { alignItems: 'flex-end' }]} accessibilityRole="button" accessibilityLabel="More options">
            <Icon name="dots-horizontal" size={26} />
          </Pressable>
        </Row>
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.lg, gap: 10 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {conv.messages.length ? null : <Text style={styles.hint}>Say hi and tell {otherFirst} what’s going on.</Text>}
        {conv.messages.map((m) => (
          <Bubble key={m.id} m={m} mine={m.kind !== 'system' && m.from === role} />
        ))}
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {conv.blocked ? (
          <Text style={styles.hint}>You blocked {otherFirst}.</Text>
        ) : (
          <Row gap={10}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={`Message ${otherFirst}`}
              placeholderTextColor={colors.muted}
              style={styles.input}
              multiline
            />
            <Pressable onPress={onSend} disabled={!text.trim()} style={[styles.send, !text.trim() && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Send">
              <Icon name="send" size={20} color={colors.cream} />
            </Pressable>
          </Row>
        )}
      </View>

      <ActionSheet visible={menu === 'main'} title={otherName} options={mainOptions} onClose={() => setMenu(null)} />
      <ActionSheet visible={menu === 'report'} title={`Report ${otherFirst}`} options={reportOptions} onClose={() => setMenu(null)} />
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, mine }: { m: Message; mine: boolean }) {
  if (m.kind === 'system') return <Text style={styles.hint}>{m.text}</Text>;
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        <Text style={[styles.bubbleText, { color: mine ? colors.cream : colors.ink }]}>{m.text}</Text>
      </View>
      <Text style={styles.time}>{fmtTime(m.at)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.bg, paddingHorizontal: space.md, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  tap: { width: 44, height: 44, justifyContent: 'center' },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  headerName: { flex: 1, fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  hint: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', paddingVertical: 8 },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  mine: { backgroundColor: colors.ink, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  bubbleText: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  time: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted, marginTop: 3, marginHorizontal: 6 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg, paddingHorizontal: space.md, paddingTop: 10 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brick, alignItems: 'center', justifyContent: 'center' },
});
