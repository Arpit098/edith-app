// Settings → Background, the one look setting left (Arpit, 21 Dec: "delete the customization
// options, only keep background edit"). A preview at the top shows the background with a card and
// two bubbles on it, as the app draws them; under it the backgrounds, gradients and Arpit's photos.
// A tap applies at once; a slider being dragged or a gradient being built shows in the preview only
// (draft.ts) and is applied on release or Save.

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { bubbleFace, colors, DEFAULT_BACKGROUND, radius, space, ThemeContext, type, useAppearance } from '../../core/theme';
import { Ambient } from '../../ui/Ambient';
import { Button } from '../../ui/Button';
import { SettingsPageBody } from '../../ui/SettingsRows';
import { Surface } from '../../ui/Surface';
import { createDraft, usePreviewTheme, type DraftStore } from './draft';
import { PhotoChoices } from './PhotoChoices';
import { BackgroundSection } from './sections';

export function BackgroundSettings() {
  const [draft] = useState(createDraft);
  const { appearance, set, photos } = useAppearance();
  const preview = usePreviewTheme(draft);
  return (
    <SettingsPageBody>
      <Preview draft={draft} />
      <Surface level="card" style={styles.card}>
        <BackgroundSection appearance={appearance} set={set} onDraft={draft.put} />
      </Surface>
      <Surface level="card" style={styles.card}>
        <PhotoChoices appearance={appearance} set={set} photos={photos} preview={preview} onDraft={draft.put} />
      </Surface>
      <View style={styles.reset}>
        <Button
          small
          variant="ghost"
          icon="restore"
          label="Back to the default"
          disabled={appearance.background === DEFAULT_BACKGROUND}
          onPress={() => set({ background: DEFAULT_BACKGROUND })}
          accessibilityLabel="Background back to the default"
        />
      </View>
    </SettingsPageBody>
  );
}

/** The background as it will look (the draft over the chosen one), with a card and two bubbles on it. */
function Preview({ draft }: { draft: DraftStore }) {
  const theme = usePreviewTheme(draft);
  return (
    <ThemeContext.Provider value={theme}>
      <View style={styles.preview} testID="background-preview" accessibilityLabel="Preview of the background" accessible>
        <Ambient />
        <View style={styles.scene}>
          <Surface level="card" radius={radius.m} style={styles.tile}>
            <Text style={styles.tileText}>Hello, Arpit</Text>
          </Surface>
          <View style={[styles.bubble, styles.mine, bubbleFace(theme.my)]}>
            <Text style={styles.text}>Any mail today?</Text>
          </View>
          <View style={[styles.bubble, styles.edith, bubbleFace(theme.edith)]}>
            <Text style={styles.text}>Two new ones. Nothing urgent.</Text>
          </View>
        </View>
      </View>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: { padding: space.l, gap: space.m },
  reset: { alignItems: 'flex-start' },
  preview: { height: 220, borderRadius: radius.l, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  scene: { flex: 1, padding: space.l, gap: space.s, justifyContent: 'flex-end' },
  tile: { padding: space.m, marginBottom: 'auto' },
  tileText: { color: colors.text, fontSize: type.size.title, fontWeight: '600' },
  bubble: { borderRadius: radius.l, borderWidth: 1, paddingHorizontal: space.m, paddingVertical: space.s, maxWidth: '80%' },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: radius.s },
  edith: { alignSelf: 'flex-start', borderBottomLeftRadius: radius.s },
  text: { color: colors.text, fontSize: type.size.body },
});
