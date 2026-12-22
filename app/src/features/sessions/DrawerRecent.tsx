// The drawer's conversations (Arpit, 21 Dec: off Home, into the menu): a New chat button and the most
// recent conversations, the current one marked; "All conversations" opens the full list. Picking one
// switches to it and opens the chat, which closes the drawer (the shell closes it on app.open).

import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Session } from '../../core/api';
import { timeAgo } from '../../common/format';
import { useStore } from '../../core/store';
import { colors, radius, space, type } from '../../core/theme';
import { Icon } from '../../ui/Icon';
import { toast } from '../../ui/toast';
import { recent, sessionName } from './home';
import type { HomeActions } from './HomeScreen';
import type { SessionsModel, SessionsState } from './model';

const COUNT = 6;
const selectList = (s: SessionsState) => s.list;
const selectLoading = (s: SessionsState) => s.loading;
const selectSwitchingId = (s: SessionsState) => s.switching?.id ?? null;

export function DrawerRecent({ model, actions }: { model: SessionsModel; actions: HomeActions }) {
  const list = useStore(model.store, selectList);
  const loading = useStore(model.store, selectLoading);
  const switchingId = useStore(model.store, selectSwitchingId);
  const [creating, setCreating] = useState(false);
  const shown = recent(list, COUNT);

  const startNew = useCallback(() => {
    if (creating) return;
    setCreating(true);
    void model
      .newSession()
      .then((r) => {
        toast(r.message);
        if (r.ok) actions.openChat(true);
      })
      .finally(() => setCreating(false));
  }, [creating, model, actions]);

  const pick = useCallback(
    (s: Session) => {
      if (s.current) {
        actions.openChat();
        return;
      }
      if (switchingId) return;
      void model.resume(s.session_id).then((err) => {
        if (err) toast(err);
        else actions.openChat();
      });
    },
    [model, actions, switchingId],
  );

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={styles.heading} accessibilityRole="header">
          Recent
        </Text>
        <Pressable onPress={startNew} disabled={creating} hitSlop={8} style={styles.newBtn} accessibilityRole="button" accessibilityLabel="New chat" accessibilityState={{ busy: creating }}>
          {creating ? <ActivityIndicator size="small" color={colors.accentText} /> : <Icon name="plus" size={16} color={colors.accentText} />}
          <Text style={styles.newText}>New chat</Text>
        </Pressable>
      </View>
      {shown.length ? (
        shown.map((s) => <Row key={s.session_id} s={s} switching={switchingId === s.session_id} onPress={pick} />)
      ) : (
        <Text style={styles.none}>{loading ? 'Loading…' : 'No conversations yet.'}</Text>
      )}
      <Pressable onPress={actions.openAll} android_ripple={{ color: colors.ripple }} style={styles.all} accessibilityRole="button" accessibilityLabel="All conversations">
        <Text style={styles.allText}>All conversations</Text>
        <Icon name="chevron-right" size={18} color={colors.textDim} />
      </Pressable>
    </View>
  );
}

const Row = memo(function Row({ s, switching, onPress }: { s: Session; switching: boolean; onPress: (s: Session) => void }) {
  const name = sessionName(s);
  return (
    <Pressable
      onPress={() => onPress(s)}
      android_ripple={{ color: colors.ripple }}
      style={[styles.row, s.current && styles.rowOn]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${s.current ? 'current conversation' : timeAgo(s.updated)}`}
      accessibilityHint={s.current ? 'Opens the chat' : 'Switches to this conversation and opens the chat'}
    >
      <Text style={[styles.rowTitle, s.current && styles.rowTitleOn]} numberOfLines={1}>
        {name}
      </Text>
      {switching ? <ActivityIndicator size="small" color={colors.textDim} /> : <Text style={styles.rowMeta}>{s.current ? 'Now' : timeAgo(s.updated)}</Text>}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  box: { gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline, paddingTop: space.m },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.m, paddingBottom: space.s },
  heading: { color: colors.textDim, fontSize: type.size.small, fontWeight: '600' },
  newBtn: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 32, paddingHorizontal: space.m, borderRadius: radius.pill, backgroundColor: colors.accent },
  newText: { color: colors.accentText, fontSize: type.size.small, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 44, paddingHorizontal: space.m, borderRadius: radius.m, overflow: 'hidden' },
  rowOn: { backgroundColor: colors.card },
  rowTitle: { flex: 1, color: colors.textSecondary, fontSize: type.size.body },
  rowTitleOn: { color: colors.text, fontWeight: '600' },
  rowMeta: { color: colors.textFaint, fontSize: type.size.caption },
  none: { color: colors.textDim, fontSize: type.size.small, paddingHorizontal: space.m, paddingVertical: space.s },
  all: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: space.m, borderRadius: radius.m, overflow: 'hidden', marginTop: space.xs },
  allText: { color: colors.text, fontSize: type.size.small, fontWeight: '600' },
});
