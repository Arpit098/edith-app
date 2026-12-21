// Home (Arpit, 21 Dec, from his reference): the app opens here. A greeting ("Good evening, Arpit /
// How can I help you today?"), two big cards (New conversation, Continue the current one), the
// most recent conversations to pick up, and an "Ask EDITH anything…" bar at the bottom that opens
// the chat ready to type. Starting, continuing or picking a conversation opens the chat (app.open).

import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Session } from '../../core/api';
import { timeAgo } from '../../common/format';
import { useStore } from '../../core/store';
import { colors, radius, space, type, useChrome, useTheme } from '../../core/theme';
import { Icon } from '../../ui/Icon';
import { Squish } from '../../ui/motion';
import { Surface } from '../../ui/Surface';
import { toast } from '../../ui/toast';
import { greeting, OWNER, recent, sessionName } from './home';
import type { SessionsModel, SessionsState } from './model';

const RECENT = 5;

export interface HomeActions {
  /** Open the live chat; `type`: with the message box focused (the keyboard up). */
  openChat(type?: boolean): void;
  /** Open the full list of conversations. */
  openAll(): void;
}

const selectList = (s: SessionsState) => s.list;
const selectLoading = (s: SessionsState) => s.loading;
const selectSwitchingId = (s: SessionsState) => s.switching?.id ?? null;

export function HomeScreen({ model, actions }: { model: SessionsModel; actions: HomeActions }) {
  const list = useStore(model.store, selectList);
  const loading = useStore(model.store, selectLoading);
  const switchingId = useStore(model.store, selectSwitchingId);
  const chromeInsets = useChrome();
  const theme = useTheme();
  const [creating, setCreating] = useState(false);
  const current = list.find((s) => s.current) ?? null;
  const shown = recent(list, RECENT);

  const startNew = useCallback(() => {
    if (creating) return;
    setCreating(true);
    void model
      .newSession()
      .then((r) => {
        toast(r.message);
        if (r.ok) actions.openChat();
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
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: chromeInsets.top + space.xl, paddingBottom: chromeInsets.bottom + ASK + space.xl }]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void model.refresh()} colors={[theme.accent]} progressBackgroundColor={colors.surface} progressViewOffset={chromeInsets.top} />}
        keyboardShouldPersistTaps="handled"
      >
        <View accessible accessibilityRole="header" accessibilityLabel={`${greeting()}, ${OWNER}. How can I help you today?`}>
          <Text style={styles.hello}>{`${greeting()}, ${OWNER}`}</Text>
          <Text style={styles.ask}>How can I help you today?</Text>
        </View>

        <View style={styles.cards}>
          <BigCard icon="plus" title="New conversation" detail="Start fresh with EDITH" onPress={startNew} busy={creating} />
          <BigCard
            icon="message-text-outline"
            title="Continue"
            detail={current ? sessionName(current) : 'Pick up where you left off'}
            onPress={() => (current ? pick(current) : actions.openChat())}
          />
        </View>

        <View style={styles.recentHead}>
          <Text style={styles.heading} accessibilityRole="header">
            Recent conversations
          </Text>
          <Pressable onPress={actions.openAll} hitSlop={10} accessibilityRole="button" accessibilityLabel="See all conversations">
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>
        {shown.length ? (
          <Surface level="card" style={styles.list}>
            {shown.map((s, i) => (
              <RecentRow key={s.session_id} s={s} first={i === 0} switching={switchingId === s.session_id} onPress={pick} />
            ))}
          </Surface>
        ) : (
          <Text style={styles.none}>{loading ? 'Loading…' : 'No saved conversations yet.'}</Text>
        )}
      </ScrollView>

      <View style={[styles.askSlot, { bottom: chromeInsets.bottom + space.s }]}>
        <Squish onPress={() => actions.openChat(true)} accessibilityRole="button" accessibilityLabel="Ask EDITH anything" accessibilityHint="Opens the chat, ready to type">
          <Surface level="surface" radius={ASK / 2} style={styles.askBar}>
            <Icon name="message-outline" size={20} color={colors.textDim} />
            <Text style={styles.askText}>Ask EDITH anything…</Text>
            <Icon name="arrow-right" size={20} color={colors.textDim} />
          </Surface>
        </Squish>
      </View>
    </View>
  );
}

/** One of the two big cards: an icon in a soft well at the top, a title and a dim line under it. */
const BigCard = memo(function BigCard({ icon, title, detail, onPress, busy }: { icon: string; title: string; detail: string; onPress: () => void; busy?: boolean }) {
  return (
    <Squish onPress={onPress} disabled={busy} outerStyle={styles.cardOuter} style={styles.fill} accessibilityRole="button" accessibilityLabel={`${title}: ${detail}`} accessibilityState={{ busy: !!busy }}>
      <Surface level="card" style={styles.card}>
        <View style={styles.well}>{busy ? <ActivityIndicator color={colors.text} /> : <Icon name={icon} size={22} color={colors.text} />}</View>
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardDetail} numberOfLines={2}>
            {detail}
          </Text>
        </View>
      </Surface>
    </Squish>
  );
});

const RecentRow = memo(function RecentRow({ s, first, switching, onPress }: { s: Session; first: boolean; switching: boolean; onPress: (s: Session) => void }) {
  const name = sessionName(s);
  return (
    <Pressable
      onPress={() => onPress(s)}
      android_ripple={{ color: colors.ripple }}
      style={[styles.row, !first && styles.rowLine]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${s.current ? 'current conversation' : timeAgo(s.updated)}`}
      accessibilityHint={s.current ? 'Opens the chat' : 'Switches to this conversation and opens the chat'}
    >
      <View style={styles.rowIcon}>
        <Icon name="chat-outline" size={18} color={colors.textDim} />
      </View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {name}
      </Text>
      {switching ? <ActivityIndicator color={colors.textDim} /> : <Text style={styles.rowMeta}>{s.current ? 'Current' : timeAgo(s.updated)}</Text>}
      <Icon name="chevron-right" size={20} color={colors.textFaint} />
    </Pressable>
  );
});

const ASK = 52;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.l, gap: space.l },
  hello: { color: colors.text, fontSize: 30, fontWeight: '600', letterSpacing: -0.3 },
  ask: { color: colors.textDim, fontSize: 30, fontWeight: '500', letterSpacing: -0.3, lineHeight: 36 },
  cards: { flexDirection: 'row', gap: space.m, marginTop: space.s },
  cardOuter: { flex: 1 },
  fill: { flex: 1 },
  card: { flex: 1, minHeight: 150, padding: space.l, justifyContent: 'space-between' },
  well: { width: 40, height: 40, borderRadius: radius.m, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  cardText: { gap: 2, marginTop: space.l },
  cardTitle: { color: colors.text, fontSize: type.size.title, fontWeight: '600' },
  cardDetail: { color: colors.textDim, fontSize: type.size.small },
  recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.s },
  heading: { color: colors.textDim, fontSize: type.size.small, fontWeight: '600' },
  seeAll: { color: colors.text, fontSize: type.size.small, fontWeight: '600' },
  list: { paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingHorizontal: space.l },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  rowIcon: { width: 32, height: 32, borderRadius: radius.s, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flex: 1, color: colors.text, fontSize: type.size.body, fontWeight: '500' },
  rowMeta: { color: colors.textDim, fontSize: type.size.small },
  none: { color: colors.textDim, fontSize: type.size.body },
  askSlot: { position: 'absolute', left: space.l, right: space.l },
  askBar: { height: ASK, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l },
  askText: { flex: 1, color: colors.textFaint, fontSize: type.size.body },
});
