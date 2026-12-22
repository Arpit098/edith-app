// The voice screen (Arpit's reference, 22 Dec): while EDITH listens the whole screen turns to it. A
// dark page, the dotted orb swelling with the voice, "Listening…" and the time under it, and three
// buttons at the bottom: start over, a big gradient mic (done: transcribe), and ✕ (discard).
// Speech is transcribed after it ends (there are no live words), so the screen says what it's
// doing instead: listening, then writing it down. Android's back discards, as ✕ does. It opens on
// its own when recording starts (the composer's mic, the Talk buttons, the widget) and closes when
// the words land in the box or are sent.

import { memo, useCallback, useContext } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useStore } from '../../core/store';
import { chat, colors, space, type } from '../../core/theme';
import { Curtain } from '../../ui/Curtain';
import { DotOrb } from '../../ui/DotOrb';
import { Gradient } from '../../ui/Gradient';
import { Icon } from '../../ui/Icon';
import { Squish } from '../../ui/motion';
import { clock } from './VoiceBar';
import { MAX_RECORDING_MS, type VoiceModel, type VoiceState } from './voice';

const selectPhase = (s: VoiceState) => s.phase;
const selectSeconds = (s: VoiceState) => Math.floor(s.elapsedMs / 1000);
const selectLevel = (s: VoiceState) => Math.round(s.level * 20) / 20; // 5% steps: fewer re-renders
const selectAutoSend = (s: VoiceState) => s.autoSend;

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };
const MIC = 84;
const SIDE = 52;

export const VoiceScreen = memo(function VoiceScreen({ voice, onDone }: { voice: VoiceModel; onDone: () => void }) {
  const phase = useStore(voice.store, selectPhase);
  const seconds = useStore(voice.store, selectSeconds);
  const level = useStore(voice.store, selectLevel);
  const autoSend = useStore(voice.store, selectAutoSend);
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS; // none outside the app (tests)
  const open = phase === 'recording' || phase === 'transcribing';
  const writing = phase === 'transcribing';
  const left = MAX_RECORDING_MS / 1000 - seconds;

  const discard = useCallback(() => void voice.cancel(), [voice]);
  const again = useCallback(() => {
    void voice.cancel().then(() => voice.start());
  }, [voice]);

  return (
    <Modal visible={open} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={writing ? () => {} : discard}>
      <View style={[styles.page, { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.xl }]} testID="voice-screen">
        <Curtain style={styles.curtain} />
        <View style={styles.head}>
          <Text style={styles.brand}>EDITH</Text>
          <Text style={styles.sub}>{writing ? 'Writing it down' : autoSend ? 'Sends when you finish' : 'Goes in the box when you finish'}</Text>
        </View>

        <View style={styles.middle}>
          <DotOrb level={writing ? 0 : level} busy={writing} />
          <View style={styles.words} accessibilityLiveRegion="polite">
            <Text style={styles.big} accessibilityRole="header">
              {writing ? 'Writing it down…' : seconds < 1 ? 'Go ahead, I’m listening' : 'Listening…'}
            </Text>
            {writing ? (
              <ActivityIndicator color={colors.textDim} />
            ) : (
              <Text style={[styles.time, left <= 10 && styles.warn]} accessibilityLabel={`Recording, ${seconds} seconds`}>
                {left <= 10 ? `${clock(seconds)} · ${left}s left` : clock(seconds)}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.controls}>
          <Pressable onPress={again} disabled={writing} hitSlop={10} style={[styles.side, writing && styles.off]} accessibilityRole="button" accessibilityLabel="Start over">
            <Icon name="restart" size={24} color={colors.text} />
          </Pressable>
          <Squish onPress={onDone} disabled={writing} outerStyle={styles.micOuter} style={styles.mic} accessibilityRole="button" accessibilityLabel="Done talking" accessibilityHint={autoSend ? 'Transcribes and sends it' : 'Transcribes it into the message box'} accessibilityState={{ busy: writing }}>
            <Gradient colors={chat.gradient} angle={135} style={StyleSheet.absoluteFill} />
            {writing ? <ActivityIndicator color={chat.ink} /> : <Icon name="microphone" size={34} color={chat.ink} />}
          </Squish>
          <Pressable onPress={discard} disabled={writing} hitSlop={10} style={[styles.side, writing && styles.off]} accessibilityRole="button" accessibilityLabel="Discard recording">
            <Icon name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: chat.bg, paddingHorizontal: space.xl },
  curtain: { top: 0, height: 260, opacity: 0.55 },
  head: { alignItems: 'center', gap: 2 },
  brand: { color: colors.text, fontSize: type.size.title, fontWeight: '700', letterSpacing: 1 },
  sub: { color: colors.textDim, fontSize: type.size.small },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  words: { alignItems: 'center', gap: space.s, minHeight: 72 },
  big: { color: colors.text, fontSize: 26, fontWeight: '600', textAlign: 'center' },
  time: { color: colors.textDim, fontSize: type.size.body, fontVariant: ['tabular-nums'] },
  warn: { color: colors.warn },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  side: { width: SIDE, height: SIDE, borderRadius: SIDE / 2, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  micOuter: { width: MIC, height: MIC },
  mic: { flex: 1, borderRadius: MIC / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
