// Composition root: the only place that picks adapters and wires them to core and the features.

import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createAndroidInstaller } from './adapters/installer/android';
import { createExpoMediaPicker } from './adapters/media/expo';
import { createExpoReceivedFiles } from './adapters/media/expo/received';
import { createExpoWallpapers } from './adapters/media/expo/wallpapers';
import { createAndroidRecorder } from './adapters/recorder/android';
import { createAsyncStorage } from './adapters/storage/async-storage';
import { createSecureStorage } from './adapters/storage/secure-store';
import { createServerWhisper } from './adapters/stt/server-whisper';
import { createAndroidSystem } from './adapters/system/android';
import { createEdithApiTransport } from './adapters/transport/edith-api';
import { createExpoOtaUpdates } from './adapters/updates/expo-updates';
import { createAppStateVisibility } from './adapters/visibility/react-native';
import { createAndroidLaunchLinks, createAndroidWidgets } from './adapters/widget/android';
import { createApi } from './core/api';
import { Connection } from './core/connection';
import { EventBus } from './core/events';
import { loadFeatures } from './core/feature';
import { createAppearanceStore, type AppearanceStore } from './core/appearance';
import { useStore } from './core/store';
import { AppearanceContext, MotionContext, resolveTheme, ThemeContext, type AppearanceControl, type MotionSettings, type Theme } from './core/theme';
import { features } from './features';
import { Shell } from './shell/Shell';

function boot() {
  const transport = createEdithApiTransport();
  const storage = createSecureStorage();
  const data = createAsyncStorage();
  const installer = createAndroidInstaller() ?? undefined;
  const ota = createExpoOtaUpdates();
  const recorder = createAndroidRecorder() ?? undefined;
  const stt = createServerWhisper(transport);
  const system = createAndroidSystem();
  const visibility = createAppStateVisibility();
  const bus = new EventBus();
  const api = createApi(transport);
  const connection = new Connection(transport, storage, bus);
  const loaded = loadFeatures(features, { bus, ports: { transport, storage, data, installer, ota, recorder, stt, media: createExpoMediaPicker(), files: createExpoReceivedFiles(data), status: system?.status, notifier: system?.notifier, push: system?.push, haptics: system?.haptics, widgets: createAndroidWidgets() ?? undefined, visibility }, api, connection });
  return { connection, loaded, visibility, links: createAndroidLaunchLinks(), appearance: createAppearanceStore(data, createExpoWallpapers()) };
}

/** The active theme from the chosen background, applied at once (a change re-renders through the context). */
function useTheme(appearance: AppearanceStore): { theme: Theme; control: AppearanceControl } {
  const chosen = useStore(appearance.store, (a) => a);
  const theme = useMemo(() => resolveTheme(chosen), [chosen]);
  const control = useMemo(() => ({ appearance: chosen, set: appearance.set, photos: appearance.photos }), [chosen, appearance]);
  return { theme, control };
}

/** Motion as Android's settings say ("Remove animations"). */
function useMotionSettings(): MotionSettings {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);
  return useMemo(() => ({ reduceMotion }), [reduceMotion]);
}

export default function App() {
  const [app] = useState(boot);
  useEffect(() => {
    void app.connection.load();
    void app.appearance.load();
    // Leaving the app: write a pending appearance change now (Android may kill the app before its timer).
    const off = app.visibility.onChange((active) => {
      if (!active) app.appearance.flush();
    });
    return () => {
      off();
      app.connection.dispose();
      app.loaded.cleanup();
      app.appearance.dispose();
    };
  }, [app]);
  const motion = useMotionSettings();
  const { theme, control } = useTheme(app.appearance);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppearanceContext.Provider value={control}>
        <ThemeContext.Provider value={theme}>
          <MotionContext.Provider value={motion}>
            <View style={[styles.root, { backgroundColor: theme.bg }]}>
              <Shell loaded={app.loaded} connection={app.connection} links={app.links} />
            </View>
          </MotionContext.Provider>
        </ThemeContext.Provider>
      </AppearanceContext.Provider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
