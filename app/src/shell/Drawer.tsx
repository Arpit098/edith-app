// The drawer (Arpit, 21 Dec: "instead of popups now show drawer menu"): the menu button at the top
// left slides a panel in from the left over a dimmed screen. It holds the brand and the connection,
// the main screens (the current one marked), and what features add to it (the recent
// conversations, with New chat). A tap on the dimmed part, a swipe to the left, Android's back or
// any navigation closes it. It stays mounted only while open or closing, so a closed drawer costs nothing.

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, motion, radius, space, type } from '../core/theme';
import { Icon } from '../ui/Icon';
import { Squish, useReduceMotion } from '../ui/motion';

export interface DrawerItem {
  name: string;
  title: string;
  icon: string;
}

export const TOUCH = 44; // dp: the smallest comfortable touch target
const MAX_WIDTH = 340;

/** The menu button: 44 dp, labelled, says whether the drawer is open. */
export const MenuButton = memo(function MenuButton({ open, onPress }: { open: boolean; onPress: () => void }) {
  return (
    <Squish
      onPress={onPress}
      outerStyle={styles.button}
      style={styles.buttonInner}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Close the menu' : 'Menu'}
      accessibilityState={{ expanded: open }}
      testID="menu-button"
    >
      <Icon name="menu" size={22} color={colors.text} />
    </Squish>
  );
});

export interface DrawerProps {
  open: boolean;
  items: DrawerItem[];
  current: string | null; // the screen shown (null: one that isn't listed)
  /** The top of the drawer: the brand and the connection. */
  header: ReactNode;
  /** What features add (the recent conversations), under the screens. */
  children?: ReactNode;
  onSelect: (name: string) => void;
  onClose: () => void;
}

export function Drawer({ open, items, current, header, children, onSelect, onClose }: DrawerProps) {
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(MAX_WIDTH, Math.round(screen * 0.84));
  const [mounted, setMounted] = useState(open);
  const p = useSharedValue(0); // 0 closed, 1 open
  const openNow = useRef(open);
  openNow.current = open;
  const unmountIfClosed = useCallback(() => {
    if (!openNow.current) setMounted(false);
  }, []);

  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    if (open) {
      p.value = reduce ? 1 : withSpring(1, motion.spring);
    } else if (reduce) {
      p.value = 0;
      setMounted(false);
    } else {
      p.value = withTiming(0, { duration: motion.normal }, (finished) => {
        if (finished) scheduleOnRN(unmountIfClosed);
      });
    }
  }, [open, mounted, reduce, p, unmountIfClosed]);

  // Back closes the drawer first (handlers run newest first, so this one beats the shell's).
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  // A swipe to the left drags it shut; let go past a third (or with a flick) and it closes. Only a
  // clearly sideways move is taken, so the list inside still scrolls.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => {
          p.value = Math.max(0, Math.min(1, 1 + g.dx / width));
        },
        onPanResponderRelease: (_, g) => {
          if (p.value < 0.66 || g.vx < -0.6) closeRef.current();
          else p.value = withSpring(1, motion.spring);
        },
        onPanResponderTerminate: () => {
          p.value = withSpring(1, motion.spring);
        },
      }),
    [p, width],
  );

  const panel = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(p.value, [0, 1], [-width - 24, 0]) }] }));
  const scrim = useAnimatedStyle(() => ({ opacity: p.value }));

  if (!mounted) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'} testID="drawer">
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close the menu" importantForAccessibility="no" />
      </Animated.View>
      <Animated.View {...swipe.panHandlers} style={[styles.panel, { width, paddingTop: insets.top + space.m, paddingBottom: insets.bottom }, panel]} accessibilityViewIsModal testID="drawer-panel">
          <View style={styles.head}>{header}</View>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View accessibilityRole="menu" style={styles.items}>
              {items.map((item) => {
                const on = item.name === current;
                return (
                  <Pressable
                    key={item.name}
                    onPress={() => onSelect(item.name)}
                    android_ripple={{ color: colors.ripple }}
                    style={[styles.item, on && styles.itemOn]}
                    accessibilityRole="menuitem"
                    accessibilityLabel={on ? `${item.title}, current screen` : item.title}
                    accessibilityState={{ selected: on }}
                  >
                    <Icon name={item.icon} size={22} color={on ? colors.text : colors.textDim} />
                    <Text style={[styles.itemText, on && styles.itemTextOn]}>{item.title}</Text>
                  </Pressable>
                );
              })}
            </View>
            {children}
          </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: TOUCH, height: TOUCH, marginLeft: -space.xs },
  buttonInner: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: TOUCH / 2, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  scrim: { backgroundColor: colors.scrim },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.surface,
    borderTopRightRadius: radius.l,
    borderBottomRightRadius: radius.l,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  head: { paddingHorizontal: space.l, paddingBottom: space.m, gap: space.s },
  body: { paddingHorizontal: space.s, paddingBottom: space.xl, gap: space.l },
  items: { gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48, paddingHorizontal: space.m, borderRadius: radius.m, overflow: 'hidden' },
  itemOn: { backgroundColor: colors.cardRaised },
  itemText: { flex: 1, color: colors.textSecondary, fontSize: type.size.body, fontWeight: '500' },
  itemTextOn: { color: colors.text, fontWeight: '600' },
});
