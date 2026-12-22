// App frame: connect gate, header (the menu button, title and status chip), banner panels, the current
// screen and the drawer (the main screens and what features add to it).

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Connection, ConnectionState } from '../core/connection';
import { localEvent } from '../core/events';
import { ToolsContext, type LoadedFeatures, type Tool, type ToolsValue } from '../core/feature';
import type { LaunchLinks } from '../core/ports';
import { createStore, useStore } from '../core/store';
import { ChromeContext, chrome, colors, space, type, useTheme } from '../core/theme';
import { Ambient } from '../ui/Ambient';
import { Surface } from '../ui/Surface';
import { Icon } from '../ui/Icon';
import { BRAND_FONT, useBrandFont } from './brandFont';
import { ConnectionPill } from './ConnectionPill';
import { ConnectScreen } from './ConnectScreen';
import { titleBox, type HeaderLayout, type TitleBox } from './headerTitle';
import { linkTarget, useDeepLinks } from './links';
import { Drawer, MenuButton } from './Drawer';
import { back, current, navigate, type NavState } from './navigation';
import { SERVER_CONNECTION, SettingsScreen } from './SettingsScreen';
import { ToolsScreen } from './ToolsScreen';

interface Route {
  name: string;
  title: string;
  icon: string;
  component: ComponentType;
  clearHeader?: boolean;
}

const selectLink = (s: ConnectionState) => s.link;
const APP_TITLE = 'E.D.I.T.H';

export function Shell({ loaded, connection, links = null }: { loaded: LoadedFeatures; connection: Connection; links?: LaunchLinks | null }) {
  const link = useStore(connection.store, selectLink);
  const theme = useTheme();
  const brandFont = useBrandFont(); // starts loading at once; nothing waits for it
  if (link === 'loading') {
    return (
      <View style={[styles.splash, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.accent} size="large" />
      </View>
    );
  }
  if (link === 'unconfigured') return <ConnectScreen connection={connection} />;
  return <Main loaded={loaded} connection={connection} brandFont={brandFont} links={links} />;
}

function Main({ loaded, connection, brandFont, links }: { loaded: LoadedFeatures; connection: Connection; brandFont: boolean; links: LaunchLinks | null }) {
  const insets = useSafeAreaInsets();
  const tabNames = useMemo(() => new Set([...loaded.screens.filter((s) => s.tab).map((s) => s.name), 'tools', 'settings']), [loaded]);
  const [nav, setNav] = useState<NavState>(() => ({ tab: loaded.screens.find((s) => s.tab)?.name ?? 'tools', stack: [] }));
  const navRef = useRef(nav);
  navRef.current = nav;
  const go = useCallback((screen: string) => setNav((s) => navigate(s, screen, tabNames)), [tabNames]);
  // Settings opened from outside (a link, a feature, the token-rejected pill) shows the page asked
  // for, or the list: never a page left open earlier. Switching tabs by hand keeps the page.
  const [settingsPage] = useState(() => createStore<string | null>(null));
  const open = useCallback(
    (screen: string, page: string | null = null) => {
      if (screen === 'settings') settingsPage.set(page);
      go(screen);
    },
    [go, settingsPage],
  );

  // Routes: the features' screens, plus the shell's own Tools and Settings tabs (after the features' tabs).
  const { tabs, routes, home } = useMemo(() => {
    const own: Route[] = [
      { name: 'tools', title: 'Tools', icon: 'view-grid-outline', component: ToolsScreen },
      { name: 'settings', title: 'Settings', icon: 'cog-outline', component: () => <SettingsScreen connection={connection} sections={loaded.settings} open={settingsPage} /> },
    ];
    const featureRoutes: Route[] = loaded.screens.map((s) => ({ name: s.name, title: s.title, icon: s.icon ?? 'circle-outline', component: s.component, clearHeader: s.clearHeader }));
    const all = [...featureRoutes, ...own];
    const tabList = all.filter((r) => tabNames.has(r.name));
    return { tabs: tabList, routes: new Map(all.map((r) => [r.name, r])), home: tabList[0]!.name };
  }, [loaded, connection, go, tabNames, settingsPage]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const next = back(navRef.current, home);
      if (!next) return false; // on the home tab: Android leaves the app
      setNav(next);
      return true;
    });
    return () => sub.remove();
  }, [home]);

  // A tapped notification, Live Alerts pill or home-screen widget: edith://live, edith://approvals,
  // edith://settings/updates, edith://live/type. For a screen other than Settings the second part is
  // an action its feature carries out (app.link), e.g. the widget's Type, Mic and Attach; `trusted`
  // when the link carries this install's widget key (any app or page can send an edith:// link).
  useDeepLinks((url) => {
    const target = linkTarget(url, (name) => routes.has(name), home);
    if (!target) return;
    open(target.screen, target.page);
    if (target.page && target.screen !== 'settings') {
      connection.bus.publish(localEvent('app.link', { screen: target.screen, action: target.page, trusted: links?.trusted(url) ?? false }));
    }
  }, links);
  // A feature's own link to a screen (e.g. Settings → Train wake word).
  useEffect(
    () => connection.bus.on('app.open', (e) => routes.has(String(e.data.screen)) && open(String(e.data.screen), typeof e.data.page === 'string' ? e.data.page : null), 'shell'),
    [connection, routes, open],
  );

  const keyboard = useKeyboardVisible();
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set([nav.tab]));
  useEffect(() => setVisited((v) => (v.has(nav.tab) ? v : new Set([...v, nav.tab]))), [nav.tab]);

  const top = current(nav);
  const route = routes.get(top);
  const stacked = nav.stack.length > 0;
  const Stacked = stacked ? route?.component : undefined;
  useEffect(() => connection.bus.publish(localEvent('app.screen', { name: top })), [connection, top]);

  // The header is a flat bar over the top of the content; screens pad by its height (useChrome).
  // Nothing floats at the bottom: screens only keep clear of the gesture area (the keyboard covers
  // it when it's up).
  const [headerHeight, setHeaderHeight] = useState(insets.top + chrome.headerHeight);
  const onHeaderLayout = useCallback((e: LayoutChangeEvent) => setHeaderHeight(Math.round(e.nativeEvent.layout.height)), []);
  const chromeInsets = useMemo(() => ({ top: headerHeight, bottom: keyboard ? 0 : insets.bottom }), [headerHeight, insets.bottom, keyboard]);

  // The drawer (the menu button, top left). Any navigation closes it, a deep link included.
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleMenu = useCallback(() => setMenuOpen((o) => !o), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const pick = useCallback((name: string) => {
    setMenuOpen(false);
    go(name);
  }, [go]);
  useEffect(() => setMenuOpen(false), [top]);
  // A feature opening a screen from inside the drawer (a recent conversation) closes it too, even
  // when that screen is already the one shown.
  useEffect(() => connection.bus.on('app.open', () => setMenuOpen(false), 'shell-drawer'), [connection]);

  // Tools: a screen tool opens its screen; a prompt tool opens the chat with the words in the box.
  const tools = useMemo<ToolsValue>(
    () => ({
      tools: loaded.tools,
      use(tool: Tool) {
        setMenuOpen(false);
        if (tool.screen) {
          go(tool.screen);
          return;
        }
        if (!tool.prompt || !routes.has('live')) return;
        go('live');
        connection.bus.publish(localEvent('app.link', { screen: 'live', action: 'type', trusted: false, text: tool.prompt }));
      },
    }),
    [loaded.tools, go, routes, connection],
  );

  // The header's left side: a feature's chip (the live session's status), else the connection dot.
  const headerPanel = useMemo(() => loaded.panels.find((p) => p.slot === 'header'), [loaded]);
  const drawerPanels = useMemo(() => loaded.panels.filter((p) => p.slot === 'drawer'), [loaded]);
  const HeaderPanel = headerPanel?.component;
  const HeaderOverlay = headerPanel?.overlay;
  // Clear over a screen that draws its own top (Home, the chat); a flat bar elsewhere.
  const clear = !stacked && !!route?.clearHeader;
  const title = top === home || !route ? APP_TITLE : route.title;
  // Only the E.D.I.T.H heading takes Michroma (once loaded); other pages' titles keep the system font.
  const brand = brandFont && title === APP_TITLE;
  const box = useTitleBox(title);

  return (
    <ToolsContext.Provider value={tools}>
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ChromeContext.Provider value={chromeInsets}>
        <View style={styles.flex}>
          {/* The background (Settings → Background), under every screen. */}
          <Ambient />
          {/* Tabs stay mounted once visited (keeps scroll position and input); hidden ones don't draw. */}
          {tabs
            .filter((t) => visited.has(t.name))
            .map((t) => (
              <View key={t.name} style={[styles.flex, (stacked || t.name !== nav.tab) && styles.hidden]}>
                <t.component />
              </View>
            ))}
          {Stacked ? (
            <View style={styles.flex}>
              <Stacked />
            </View>
          ) : null}
        </View>
      </ChromeContext.Provider>

      <Surface level="surface" radius={0} edges={clear ? false : { bottom: true }} style={[styles.header, clear && styles.headerClear]}>
        <View onLayout={onHeaderLayout} style={{ paddingTop: insets.top }}>
          {/* [☰]      E.D.I.T.H      [● bubble 0:42] (Arpit, 21 Dec); other screens show their own title. */}
          <View style={styles.headerRow} onLayout={box.onRow} testID="header-row">
            {/* Its natural width, unseen: decides whether the title can sit centred (headerTitle.ts). */}
            {/* Keyed by the title (and font): remounted, it reports its layout even when the width is unchanged. */}
            <Text key={`${title}|${brand}`} style={[styles.measure, brand && styles.brand]} maxFontSizeMultiplier={brand ? BRAND_MAX_SCALE : undefined} numberOfLines={1} onLayout={box.onTitle} testID="header-title-measure" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
              {title}
            </Text>
            {/* The title in off-white; E.D.I.T.H on the home screen. Centred when it fits between the
                chip and the menu, else after the chip, cut with "…". */}
            <Text
              style={[styles.title, brand && styles.brand, box.style]}
              maxFontSizeMultiplier={brand ? BRAND_MAX_SCALE : undefined}
              numberOfLines={1}
              adjustsFontSizeToFit={box.squeezed}
              minimumFontScale={0.85}
              accessibilityRole="header"
              pointerEvents="none"
            >
              {title}
            </Text>
            {stacked ? (
              <Pressable onPress={() => setNav((s) => back(s, home) ?? s)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={styles.backBtn}>
                <Icon name="arrow-left" />
              </Pressable>
            ) : (
              <MenuButton open={menuOpen} onPress={toggleMenu} />
            )}
            <View style={styles.flex} onLayout={box.onFree} testID="header-free" />
            {HeaderPanel ? <HeaderPanel top={headerHeight} /> : <ConnectionPill connection={connection} onUnauthorized={() => open('settings', SERVER_CONNECTION)} />}
          </View>
          {loaded.panels
            .filter((p) => p.slot === 'banner')
            .map((p, i) => (
              <p.component key={i} top={headerHeight} />
            ))}
        </View>
      </Surface>

      <View style={styles.menuSlot} pointerEvents="box-none">
        {HeaderOverlay ? <HeaderOverlay top={headerHeight} /> : null}
        <Drawer
          open={menuOpen}
          items={tabs}
          current={stacked ? null : nav.tab}
          onSelect={pick}
          onClose={closeMenu}
          header={
            <>
              <Text style={[styles.drawerBrand, brandFont && styles.brand]} maxFontSizeMultiplier={BRAND_MAX_SCALE} accessibilityRole="header">
                {APP_TITLE}
              </Text>
              <View style={styles.drawerStatus}>
                <ConnectionPill connection={connection} onUnauthorized={() => open('settings', SERVER_CONNECTION)} />
              </View>
            </>
          }
        >
          {drawerPanels.map((p, i) => (
            <p.component key={i} top={0} />
          ))}
        </Drawer>
      </View>
    </KeyboardAvoidingView>
    </ToolsContext.Provider>
  );
}

/** The header title's place, from the measured row, free space and title (shell/headerTitle.ts). */
function useTitleBox(title: string) {
  // The measured width belongs to one title: a new title is unmeasured (hidden) until its own layout.
  const [l, setL] = useState<Omit<HeaderLayout, 'title'> & { measured: { title: string; width: number } | null }>({ row: 0, freeX: 0, freeWidth: 0, measured: null });
  const titleRef = useRef(title);
  titleRef.current = title;
  const put = useCallback((patch: Partial<typeof l>) => setL((s) => (Object.entries(patch).every(([k, v]) => s[k as keyof typeof s] === v) ? s : { ...s, ...patch })), []);
  const onRow = useCallback((e: LayoutChangeEvent) => put({ row: Math.round(e.nativeEvent.layout.width) }), [put]);
  const onFree = useCallback((e: LayoutChangeEvent) => put({ freeX: Math.round(e.nativeEvent.layout.x), freeWidth: Math.round(e.nativeEvent.layout.width) }), [put]);
  const onTitle = useCallback((e: LayoutChangeEvent) => {
    const width = Math.ceil(e.nativeEvent.layout.width);
    setL((s) => (s.measured?.title === titleRef.current && s.measured.width === width ? s : { ...s, measured: { title: titleRef.current, width } }));
  }, []);
  const width = l.measured?.title === title ? l.measured.width : 0; // 0: not measured yet
  const shown = useRef<TitleBox['align'] | null>(null); // for the hysteresis (headerTitle.ts)
  const b = titleBox({ row: l.row, freeX: l.freeX, freeWidth: l.freeWidth, title: width }, shown.current);
  useEffect(() => {
    shown.current = b?.align ?? null;
  });
  const style = b ? { left: b.left, right: b.right, textAlign: b.align } : styles.unmeasured;
  return { onRow, onFree, onTitle, style, squeezed: b?.align === 'left' };
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

const TITLE_FONT = { color: colors.text, fontSize: type.size.heading, fontWeight: '700', letterSpacing: 1.5 } as const;

// Michroma is wide: "E.D.I.T.H" is 5.11 em of advances. At 18 with 1 of tracking it's ~101 dp, a
// little wider than the bold system title it replaces, and at the 1.3x cap ~131 dp: inside the
// space between the chip and the menu on a 360 dp phone (the "…" squeeze in useTitleBox still backs
// it up). It has one weight; a bold request would make Android fake one, so it stays regular.
const BRAND_MAX_SCALE = 1.3;

const brandStyle = { fontFamily: BRAND_FONT, fontSize: 18, fontWeight: '400', letterSpacing: 1 } as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { display: 'none' },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerClear: { backgroundColor: 'transparent' },
  drawerBrand: { ...TITLE_FONT, fontSize: 20 },
  drawerStatus: { flexDirection: 'row' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, minHeight: chrome.headerHeight },
  backBtn: { paddingRight: space.xs },
  // Placed by useTitleBox (never under the chip or the menu).
  title: { position: 'absolute', left: 96, right: 96, textAlign: 'center', ...TITLE_FONT },
  // Shrink-to-fit (no right edge): its width is the title's natural width, up to the row's.
  measure: { position: 'absolute', left: 0, opacity: 0, ...TITLE_FONT },
  brand: brandStyle, // on top of title or measure: the E.D.I.T.H heading once Michroma is loaded
  unmeasured: { opacity: 0 }, // the first frame, before the row is measured

  menuSlot: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
