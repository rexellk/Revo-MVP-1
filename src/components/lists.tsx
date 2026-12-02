import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Conversation, Role } from '../data/types';
import { fmtDate, useStore } from '../store';
import { colors, fonts, space } from '../theme';
import { Avatar, Row } from './ui';

export function ConversationRow({ c, role }: { c: Conversation; role: Role }) {
  const r = useStore((s) => s.revivors.find((x) => x.id === c.revivorId));
  if (!r) return null;
  const last = c.messages[c.messages.length - 1];
  const name = role === 'driver' ? r.name : c.driverName;
  const initials = role === 'driver' ? r.initials : c.driverName.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const preview = !last
    ? 'Say hi and describe the job'
    : last.kind === 'system'
      ? last.text
      : `${last.from === role ? 'You: ' : ''}${last.text}`;
  return (
    <Pressable onPress={() => router.push(`/chat/${c.id}`)} style={({ pressed }) => [styles.conv, pressed && { backgroundColor: colors.creamSoft }]}>
      <Avatar initials={initials} tone={role === 'driver' ? r.avatarTone : colors.navyRoyal} uri={role === 'driver' ? r.photoUri : undefined} size={52} />
      <View style={{ flex: 1, gap: 3 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row gap={6} style={{ flex: 1 }}>
            <Text style={styles.convName} numberOfLines={1}>
              {name}
            </Text>
            {c.blocked ? <Text style={styles.blocked}>Blocked</Text> : null}
          </Row>
          {last ? <Text style={styles.time}>{fmtDate(last.at)}</Text> : null}
        </Row>
        <Row style={{ justifyContent: 'space-between' }} gap={10}>
          <Text numberOfLines={1} style={[styles.preview, c.unread ? { color: colors.ink, fontFamily: fonts.semibold } : null]}>
            {preview}
          </Text>
          {c.unread ? (
            <View style={styles.unread}>
              <Text style={styles.unreadText}>{c.unread}</Text>
            </View>
          ) : null}
        </Row>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  conv: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: 14 },
  convName: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, flexShrink: 1 },
  time: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted },
  preview: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  unread: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.brick, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { fontFamily: fonts.bold, fontSize: 11, color: colors.cream },
  blocked: { fontFamily: fonts.bold, fontSize: 9, letterSpacing: 0.8, color: colors.brick },
});
