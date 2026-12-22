// A tool's card (Home and the Tools page): its icon in a soft well, a small arrow in the corner, the
// name and one dim line. It fills the cell its parent gives it.

import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Tool } from '../core/feature';
import { colors, radius, space, type } from '../core/theme';
import { Icon } from './Icon';
import { Squish } from './motion';
import { Surface } from './Surface';

export const ToolCard = memo(function ToolCard({ tool, onPress }: { tool: Tool; onPress: (tool: Tool) => void }) {
  return (
    <Squish
      onPress={() => onPress(tool)}
      outerStyle={styles.cardOuter}
      style={styles.fill}
      accessibilityRole="button"
      accessibilityLabel={tool.detail ? `${tool.title}: ${tool.detail}` : tool.title}
      accessibilityHint={tool.prompt ? 'Opens the chat with this request started' : `Opens ${tool.title}`}
    >
      <Surface level="card" style={styles.card}>
        <View style={styles.top}>
          <View style={styles.well}>
            <Icon name={tool.icon} size={22} color={colors.text} />
          </View>
          <Icon name="arrow-top-right" size={18} color={colors.textFaint} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {tool.title}
          </Text>
          {tool.detail ? (
            <Text style={styles.detail} numberOfLines={2}>
              {tool.detail}
            </Text>
          ) : null}
        </View>
      </Surface>
    </Squish>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cardOuter: { flex: 1 },
  card: { flex: 1, minHeight: 132, padding: space.l, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  well: { width: 40, height: 40, borderRadius: radius.m, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  text: { gap: 2, marginTop: space.l },
  title: { color: colors.text, fontSize: type.size.title, fontWeight: '600' },
  detail: { color: colors.textDim, fontSize: type.size.small },
});
