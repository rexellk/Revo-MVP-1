import { FlatList, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { TopBar } from '../../components/layout';
import { ConversationRow } from '../../components/lists';
import { Divider, EmptyState } from '../../components/ui';
import { convsFor, isVerified, ME_ID, useStore } from '../../store';
import { colors } from '../../theme';

export default function RevivorMessages() {
  const convs = useStore(useShallow((s) => convsFor(s.conversations, 'revivor')));
  const verified = useStore((s) => {
    const me = s.revivors.find((r) => r.id === ME_ID);
    return me ? isVerified(me) : false;
  });
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Messages" />
      <FlatList
        data={convs}
        keyExtractor={(c) => c.id}
        ItemSeparatorComponent={() => <Divider style={{ marginLeft: 82 }} />}
        renderItem={({ item }) => <ConversationRow c={item} role="revivor" />}
        ListEmptyComponent={
          !verified ? (
            <EmptyState icon="shield-lock-outline" title="Not visible yet" body="Messages open up once the REVO team verifies you." />
          ) : (
            <EmptyState icon="message-outline" title="No messages yet" body="Drivers can message you after you accept their job." />
          )
        }
      />
    </View>
  );
}
