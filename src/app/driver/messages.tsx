import { useShallow } from 'zustand/react/shallow';
import { FlatList, View } from 'react-native';
import { TopBar } from '../../components/layout';
import { ConversationRow } from '../../components/lists';
import { Divider, EmptyState } from '../../components/ui';
import { convsFor, useStore } from '../../store';
import { colors } from '../../theme';

export default function DriverMessages() {
  const convs = useStore(useShallow((s) => convsFor(s.conversations, 'driver')));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Messages" />
      <FlatList
        data={convs}
        keyExtractor={(c) => c.id}
        ItemSeparatorComponent={() => <Divider style={{ marginLeft: 82 }} />}
        renderItem={({ item }) => <ConversationRow c={item} role="driver" />}
        ListEmptyComponent={
          <EmptyState icon="message-outline" title="No messages yet" body="Chat with a mechanic from their profile once one accepts your job." />
        }
      />
    </View>
  );
}
