// A flat, opaque surface (PLAN.md §4.11, "Graphite"): the header, menus and sheets ('surface'),
// cards and rows ('card'), and a card that stands out ('raised'). No blur and no translucency, so
// text on it always reads, and it costs nothing per frame. A hairline edge keeps its shape over a
// busy background; `edges` limits it (the header has one only along its bottom).

import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius as radii } from '../core/theme';

export type SurfaceLevel = 'surface' | 'card' | 'raised';

const FILL: Record<SurfaceLevel, string> = { surface: colors.surface, card: colors.card, raised: colors.cardRaised };

export interface SurfaceProps {
  level?: SurfaceLevel;
  radius?: number;
  /** Which sides carry the hairline (all by default; `false` for none). */
  edges?: { top?: boolean; bottom?: boolean; left?: boolean; right?: boolean } | false;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
}

const ALL = { top: true, bottom: true, left: true, right: true };

export const Surface = memo(function Surface({ level = 'card', radius = radii.l, edges = ALL, style, children, testID }: SurfaceProps) {
  const e = edges === false ? {} : edges;
  const line = StyleSheet.hairlineWidth;
  return (
    <View
      testID={testID}
      style={[
        styles.base,
        {
          backgroundColor: FILL[level],
          borderRadius: radius,
          borderTopWidth: e.top ? line : 0,
          borderBottomWidth: e.bottom ? line : 0,
          borderLeftWidth: e.left ? line : 0,
          borderRightWidth: e.right ? line : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  base: { overflow: 'hidden', borderColor: colors.hairline },
});
