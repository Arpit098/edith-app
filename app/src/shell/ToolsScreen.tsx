// The Tools page: every tool as a card (PLAN.md §4.4). The same cards as on Home: a screen tool
// opens its screen, a prompt tool opens the chat with its request in the box (core/feature Tool).

import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTools, type Tool } from '../core/feature';
import { space, useChrome } from '../core/theme';
import { Empty } from '../ui/Empty';
import { ToolCard } from '../ui/ToolCard';

const CARD_MIN = 160;
const keyOf = (t: Tool) => t.screen ?? t.title;

export function ToolsScreen() {
  const { tools, use } = useTools();
  const { width } = useWindowDimensions();
  const chromeInsets = useChrome();
  const columns = Math.max(2, Math.floor((width - space.l * 2) / CARD_MIN));
  if (!tools.length) {
    return (
      <View style={[styles.flex, { paddingTop: chromeInsets.top, paddingBottom: chromeInsets.bottom }]}>
        <Empty icon="toolbox-outline" title="No tools yet" detail="Each feature with a tool adds a card here." />
      </View>
    );
  }
  return (
    <FlatList
      key={columns} // numColumns can't change on the fly
      data={tools}
      numColumns={columns}
      keyExtractor={keyOf}
      renderItem={({ item }) => <ToolCard tool={item} onPress={use} />}
      contentContainerStyle={[styles.grid, { paddingTop: chromeInsets.top + space.l, paddingBottom: chromeInsets.bottom + space.l }]}
      columnWrapperStyle={styles.row}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { paddingHorizontal: space.l, gap: space.m },
  row: { gap: space.m },
});
