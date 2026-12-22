// Home (Arpit, 21 Dec, from his references): the app opens here. A greeting, a white New chat pill
// with a round Talk button beside it, the tools (Reminders, Research, Email…: a card each, see all
// on the Tools page), a row of quick asks, and an "Ask EDITH anything…" bar at the bottom. Past
// conversations are not here: they're in the drawer (DrawerRecent) and on Conversations.

import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTools, type Tool } from '../../core/feature';
import { colors, radius, space, type, useChrome } from '../../core/theme';
import { Icon } from '../../ui/Icon';
import { Squish } from '../../ui/motion';
import { Surface } from '../../ui/Surface';
import { Silk } from '../../ui/Silk';
import { ToolCard } from '../../ui/ToolCard';
import { toast } from '../../ui/toast';
import { greeting, homeTools, OWNER, QUICK_ASKS } from './home';
import type { SessionsModel } from './model';

export interface HomeActions {
  /** Open the live chat; `type`: with the message box focused (the keyboard up). */
  openChat(type?: boolean): void;
  /** Open the chat already listening (push-to-talk). */
  talk(): void;
  /** Open the full list of conversations. */
  openAll(): void;
  /** Open the Tools page. */
  openTools(): void;
}

const ASK = 52;
const SHOWN_TOOLS = 6;

export function HomeScreen({ model, actions }: { model: SessionsModel; actions: HomeActions }) {
  const chromeInsets = useChrome();
  const { tools, use } = useTools();
  const [creating, setCreating] = useState(false);
  const shown = homeTools(tools, SHOWN_TOOLS);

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

  return (
    <View style={styles.flex}>
    {/* The silk curtain from the very top, behind the clear header (ui/Silk). */}
    <Silk />
    {/* The header over Home is clear: the list scrolls in a frame under it, never behind its buttons. */}
    <View style={[styles.screen, { marginTop: chromeInsets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: chromeInsets.bottom + ASK + space.xl * 2 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View accessible accessibilityRole="header" accessibilityLabel={`${greeting()}, ${OWNER}. How can I help you today?`} style={styles.greeting}>
          <Text style={styles.hello}>{`${greeting()}, ${OWNER}`}</Text>
          <Text style={styles.ask}>How can I help you today?</Text>
        </View>

        <View style={styles.actions}>
          <Squish onPress={startNew} disabled={creating} outerStyle={styles.flex} style={styles.newChat} accessibilityRole="button" accessibilityLabel="New chat" accessibilityState={{ busy: creating }}>
            {creating ? <ActivityIndicator color={colors.accentText} /> : <Icon name="plus" size={20} color={colors.accentText} />}
            <Text style={styles.newChatText}>New chat</Text>
          </Squish>
          <Squish onPress={actions.talk} outerStyle={styles.talkOuter} style={styles.talk} accessibilityRole="button" accessibilityLabel="Talk to EDITH" accessibilityHint="Opens the chat and starts listening">
            <Icon name="microphone-outline" size={22} color={colors.text} />
          </Squish>
        </View>

        {shown.length ? (
          <View style={styles.section}>
            <SectionHead title="Tools" action="See all" onAction={actions.openTools} />
            <View style={styles.grid}>
              {pairs(shown).map((row, i) => (
                <View key={i} style={styles.gridRow}>
                  {row.map((t) => (
                    <ToolCard key={t.screen ?? t.title} tool={t} onPress={use} />
                  ))}
                  {row.length === 1 ? <View style={styles.flex} /> : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHead title="Quick asks" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsRow}>
            {QUICK_ASKS.map((q) => (
              <Chip key={q.title} ask={q} onPress={use} />
            ))}
          </ScrollView>
        </View>
      </ScrollView>

      <View style={[styles.askSlot, { bottom: chromeInsets.bottom + space.s }]}>
        <Surface level="surface" radius={ASK / 2} style={styles.askBar}>
          <Pressable style={styles.askPress} onPress={() => actions.openChat(true)} accessibilityRole="button" accessibilityLabel="Ask EDITH anything" accessibilityHint="Opens the chat, ready to type">
            <Icon name="creation-outline" size={20} color={colors.textDim} />
            <Text style={styles.askText}>Ask EDITH anything…</Text>
          </Pressable>
          <Pressable onPress={actions.talk} hitSlop={8} style={styles.askMic} accessibilityRole="button" accessibilityLabel="Talk to EDITH">
            <Icon name="microphone-outline" size={20} color={colors.text} />
          </Pressable>
        </Surface>
      </View>
    </View>
    </View>
  );
}

const SectionHead = memo(function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${action} ${title.toLowerCase()}`} style={styles.seeAll}>
          <Text style={styles.seeAllText}>{action}</Text>
          <Icon name="chevron-right" size={18} color={colors.textDim} />
        </Pressable>
      ) : null}
    </View>
  );
});

const Chip = memo(function Chip({ ask, onPress }: { ask: Tool; onPress: (t: Tool) => void }) {
  return (
    <Squish onPress={() => onPress(ask)} style={styles.chip} accessibilityRole="button" accessibilityLabel={ask.title} accessibilityHint="Opens the chat with this request started">
      <Icon name={ask.icon} size={16} color={colors.textDim} />
      <Text style={styles.chipText}>{ask.title}</Text>
    </Squish>
  );
});

/** The tools two to a row. */
function pairs<T>(list: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += 2) out.push(list.slice(i, i + 2));
  return out;
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  flex: { flex: 1 },
  content: { paddingHorizontal: space.l, paddingTop: space.m, gap: space.xl },
  greeting: { gap: space.xs, marginTop: space.s },
  hello: { color: colors.textDim, fontSize: type.size.title, fontWeight: '500' },
  ask: { color: colors.text, fontSize: 32, fontWeight: '600', letterSpacing: -0.5, lineHeight: 38 },
  actions: { flexDirection: 'row', gap: space.m },
  newChat: { height: ASK, borderRadius: ASK / 2, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  newChatText: { color: colors.accentText, fontSize: type.size.body, fontWeight: '700' },
  talkOuter: { width: ASK, height: ASK },
  talk: { flex: 1, borderRadius: ASK / 2, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline, alignItems: 'center', justifyContent: 'center' },
  section: { gap: space.m },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: type.size.heading, fontWeight: '600' },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
  seeAllText: { color: colors.textDim, fontSize: type.size.small, fontWeight: '600' },
  grid: { gap: space.m },
  gridRow: { flexDirection: 'row', gap: space.m },
  chipsRow: { marginHorizontal: -space.l },
  chips: { paddingHorizontal: space.l, gap: space.s },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s, height: 40, paddingHorizontal: space.l, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  chipText: { color: colors.textSecondary, fontSize: type.size.small, fontWeight: '600' },
  askSlot: { position: 'absolute', left: space.l, right: space.l },
  askBar: { height: ASK, flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.xs },
  askPress: { flex: 1, height: ASK, flexDirection: 'row', alignItems: 'center', gap: space.m },
  askText: { flex: 1, color: colors.textFaint, fontSize: type.size.body },
  askMic: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
});
