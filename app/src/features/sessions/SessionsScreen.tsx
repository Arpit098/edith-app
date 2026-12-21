// Conversations (Arpit's reference, 21 Dec: "All conversations"): a search box, the conversations
// grouped by day (Today, Yesterday, Previous 7 days, Older), each a row with its name and time, and
// a white "New chat" pill at the bottom right. Tapping one switches to it and opens the chat; the
// pencil renames it in place.

import { memo, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Session } from '../../core/api';
import { timeAgo } from '../../common/format';
import { useStore } from '../../core/store';
import { colors, radius, space, type, useChrome, useTheme } from '../../core/theme';
import { Button } from '../../ui/Button';
import { Empty } from '../../ui/Empty';
import { Icon } from '../../ui/Icon';
import { Squish } from '../../ui/motion';
import { toast } from '../../ui/toast';
import { filterSessions, groupByDay, sessionName, type SessionGroup } from './home';
import type { SessionsModel, SessionsState } from './model';

const selectList = (s: SessionsState) => s.list;
const selectLoading = (s: SessionsState) => s.loading;
const selectError = (s: SessionsState) => s.error;
const selectSwitchingId = (s: SessionsState) => s.switching?.id ?? null;
const keyOf = (s: Session) => s.session_id;

export function SessionsScreen({ model, openChat }: { model: SessionsModel; openChat?: () => void }) {
  const list = useStore(model.store, selectList);
  const loading = useStore(model.store, selectLoading);
  const error = useStore(model.store, selectError);
  const chromeInsets = useChrome();
  const switchingId = useStore(model.store, selectSwitchingId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const theme = useTheme();
  const sections = useMemo(() => groupByDay(filterSessions(list, query)), [list, query]);

  const refresh = useCallback(() => void model.refresh(), [model]);
  const startNew = () => {
    setCreating(true);
    model
      .newSession()
      .then((r) => {
        toast(r.message);
        if (r.ok) openChat?.();
      })
      .finally(() => setCreating(false));
  };
  const renderItem = useCallback(
    ({ item, index, section }: { item: Session; index: number; section: SessionGroup }) => (
      <Row
        s={item}
        model={model}
        first={index === 0}
        last={index === section.data.length - 1}
        switching={switchingId === item.session_id}
        anySwitching={switchingId !== null}
        editing={editing === item.session_id}
        setEditing={setEditing}
        openChat={openChat}
      />
    ),
    [model, switchingId, editing, openChat],
  );
  const renderHeader = useCallback(({ section }: { section: SessionGroup }) => <Text style={styles.group}>{section.title}</Text>, []);

  return (
    <View style={styles.screen}>
      <SectionList
        sections={sections}
        keyExtractor={keyOf}
        renderItem={renderItem}
        renderSectionHeader={renderHeader}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} colors={[theme.accent]} progressBackgroundColor={colors.surface} progressViewOffset={chromeInsets.top} />}
        contentContainerStyle={[styles.list, { paddingTop: chromeInsets.top + space.m, paddingBottom: chromeInsets.bottom + NEW_CHAT + space.xl }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.top}>
            <View style={styles.search}>
              <Icon name="magnify" size={20} color={colors.textDim} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                placeholderTextColor={colors.textFaint}
                returnKeyType="search"
                accessibilityLabel="Search conversations"
              />
              {query ? (
                <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear the search">
                  <Icon name="close-circle" size={18} color={colors.textDim} />
                </Pressable>
              ) : null}
            </View>
            {error ? <Text style={styles.error}>Couldn't load: {error}</Text> : null}
          </View>
        }
        ListEmptyComponent={loading ? null : query ? <Empty icon="magnify" title="No conversations match" /> : <Empty icon="history" title="No saved conversations yet" />}
      />
      <View style={[styles.newSlot, { bottom: chromeInsets.bottom + space.l }]}>
        <Squish onPress={startNew} disabled={creating} style={styles.newChat} accessibilityRole="button" accessibilityLabel="New conversation" accessibilityState={{ busy: creating }}>
          {creating ? <ActivityIndicator color={colors.accentText} /> : <Icon name="plus" size={20} color={colors.accentText} />}
          <Text style={styles.newChatText}>New chat</Text>
        </Squish>
      </View>
    </View>
  );
}

interface RowProps {
  s: Session;
  model: SessionsModel;
  first: boolean;
  last: boolean;
  switching: boolean;
  anySwitching: boolean;
  editing: boolean;
  setEditing: (id: string | null) => void;
  openChat?: () => void;
}

const Row = memo(function Row({ s, model, first, last, switching, anySwitching, editing, setEditing, openChat }: RowProps) {
  const [title, setTitle] = useState(s.title ?? '');
  const [saving, setSaving] = useState(false);
  const name = sessionName(s);

  if (editing) {
    const save = () => {
      setSaving(true);
      model.rename(s.session_id, title).then((err) => {
        setSaving(false);
        if (err) toast(err);
        else setEditing(null);
      });
    };
    return (
      <View style={[styles.row, styles.editRow, first && styles.firstRow, last && styles.lastRow]}>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          autoFocus
          maxLength={60}
          placeholder="Name"
          placeholderTextColor={colors.textDim}
          onSubmitEditing={save}
          returnKeyType="done"
        />
        <Button small label="Cancel" variant="ghost" onPress={() => setEditing(null)} />
        <Button small label="Save" variant="primary" onPress={save} busy={saving} />
      </View>
    );
  }

  const resume = () => {
    if (s.current) {
      openChat?.();
      return;
    }
    if (anySwitching) return;
    void model.resume(s.session_id).then((err) => {
      if (err) toast(err);
      else openChat?.();
    });
  };
  return (
    <Pressable
      style={[styles.row, first && styles.firstRow, last && styles.lastRow, s.current && styles.current]}
      onPress={resume}
      android_ripple={{ color: colors.ripple }}
      accessibilityRole="button"
      accessibilityHint={s.current ? 'Opens the chat' : 'Switch to this conversation'}
    >
      <View style={styles.rowIcon}>
        <Icon name="chat-outline" size={18} color={colors.textDim} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.meta}>
          {s.updated ? timeAgo(s.updated) : ''}
          {s.current ? ' · current' : ''}
        </Text>
      </View>
      {switching ? <ActivityIndicator color={colors.textDim} /> : null}
      <Pressable
        onPress={() => {
          setTitle(s.title ?? '');
          setEditing(s.session_id);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Rename ${name}`}
      >
        <Icon name="pencil-outline" size={18} color={colors.textFaint} />
      </Pressable>
    </Pressable>
  );
});

const NEW_CHAT = 48;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { gap: space.s, marginBottom: space.s },
  error: { color: colors.danger },
  list: { paddingHorizontal: space.l, flexGrow: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: colors.input, borderRadius: radius.m, paddingHorizontal: space.m, height: 44 },
  searchInput: { flex: 1, color: colors.text, fontSize: type.size.body, paddingVertical: 0 },
  group: { color: colors.textDim, fontSize: type.size.small, fontWeight: '600', marginTop: space.l, marginBottom: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    backgroundColor: colors.card,
    paddingHorizontal: space.m,
    minHeight: 60,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  // Each day's rows read as one card: the first row rounds the top, the last the bottom.
  firstRow: { borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l, borderTopWidth: 0 },
  lastRow: { borderBottomLeftRadius: radius.l, borderBottomRightRadius: radius.l },
  current: { backgroundColor: colors.cardRaised },
  editRow: { gap: space.s },
  rowIcon: { width: 32, height: 32, borderRadius: radius.s, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  title: { color: colors.text, fontSize: type.size.body, fontWeight: '600' },
  meta: { color: colors.textDim, fontSize: type.size.caption, marginTop: 2 },
  input: { flex: 1, color: colors.text, backgroundColor: colors.input, borderRadius: radius.s, paddingHorizontal: space.s, paddingVertical: space.xs, fontSize: type.size.body },
  newSlot: { position: 'absolute', right: space.l },
  newChat: { flexDirection: 'row', alignItems: 'center', gap: space.s, height: NEW_CHAT, paddingHorizontal: space.l + 2, borderRadius: NEW_CHAT / 2, backgroundColor: colors.accent },
  newChatText: { color: colors.accentText, fontSize: type.size.body, fontWeight: '700' },
});
