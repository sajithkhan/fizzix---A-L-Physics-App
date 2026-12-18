import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { radius, useTheme } from '@/theme';
import { clock, progressPercent, totalMs } from './explanation-audio';
import type { ExplanationAudio } from './use-explanation-audio';
import { speedLabel, type Speed } from './audio-speed';
import type { OfflineAudio } from './use-offline-audio';

/**
 * ST-22 · the "Listen" card at the top of the explanation (Screen 5): ▶ plays the explanation
 * read aloud in the question's medium, ❚❚ pauses. While it plays, the line under "Listen" says
 * which part is being read and the bar shows how far through the whole explanation it is.
 * ST-23: "Speed" cycles 1x, 1.25x and 1.5x; the length shown is the time it takes at that speed.
 * ST-24: "Offline" saves the audio of the set's answered questions on the phone.
 */
export function ListenCard(props: {
  audio: ExplanationAudio;
  onToggle(): void;
  speed: Speed;
  onSpeed(): void;
  offline: OfflineAudio;
  onOffline(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { audio, onToggle, speed, onSpeed, offline, onOffline } = props;
  const playing = audio.kind === 'ready' && audio.playing;
  const loading = audio.kind === 'loading';
  const none = audio.kind === 'none';
  const percent =
    audio.kind === 'ready' && audio.started
      ? progressPercent(audio.parts, audio.index, audio.positionMs)
      : 0;

  return (
    <View testID="explanation-listen" style={[styles.card, { backgroundColor: colors.primary }]}>
      <View style={styles.row}>
        <Pressable
          testID="explanation-play"
          accessibilityRole="button"
          accessibilityLabel={playing ? t('listen.pause') : t('listen.play')}
          accessibilityState={{ disabled: loading || none, busy: loading }}
          disabled={loading || none}
          onPress={onToggle}
          hitSlop={4}
          style={[styles.button, { backgroundColor: colors.surface, opacity: none ? 0.6 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator color={colors.glyphText} />
          ) : (
            <Text style={[styles.icon, { color: colors.glyphText }]} aria-hidden>
              {playing ? '❚❚' : '▶'}
            </Text>
          )}
        </Pressable>
        <View style={styles.body}>
          <Text style={[styles.title, { color: colors.onPrimary }]}>{t('listen.title')}</Text>
          <Text
            testID="explanation-audio-status"
            accessibilityLiveRegion="polite"
            style={[styles.status, { color: colors.listenSubtext }]}
          >
            {statusText(audio, t)}
          </Text>
          <View
            testID="explanation-audio-progress"
            accessibilityRole="progressbar"
            accessibilityLabel={t('listen.progressA11y')}
            accessibilityValue={{ min: 0, max: 100, now: percent }}
            style={[styles.track, { backgroundColor: colors.listenTrack }]}
          >
            <View
              style={[
                styles.fill,
                { width: `${percent}%`, backgroundColor: colors.listenProgress },
              ]}
            />
          </View>
        </View>
      </View>
      <View style={styles.row}>
        <Pressable
          testID="explanation-speed"
          accessibilityRole="button"
          accessibilityLabel={t('listen.speedA11y', { speed: speedLabel(speed) })}
          onPress={onSpeed}
          hitSlop={4}
          style={[styles.chip, { backgroundColor: colors.listenChip }]}
        >
          <Text
            testID="explanation-speed-label"
            style={[styles.chipText, { color: colors.onPrimary }]}
          >
            {t('listen.speed', { speed: speedLabel(speed) })}
          </Text>
        </Pressable>
        <Pressable
          testID="explanation-offline"
          accessibilityRole="button"
          accessibilityLabel={offlineLabel(offline, t)}
          accessibilityState={{
            disabled: offline.kind === 'saving' || offline.kind === 'saved',
            busy: offline.kind === 'saving',
          }}
          disabled={offline.kind === 'saving' || offline.kind === 'saved'}
          onPress={onOffline}
          hitSlop={4}
          style={[styles.chip, { backgroundColor: colors.listenChip }]}
        >
          <Text
            testID="explanation-offline-label"
            style={[styles.chipText, { color: colors.onPrimary }]}
          >
            {offlineLabel(offline, t)}
          </Text>
        </Pressable>
        {audio.kind === 'ready' ? (
          <Text
            testID="explanation-audio-length"
            style={[styles.length, { color: colors.listenSubtext }]}
          >
            {t('listen.length', { time: clock(totalMs(audio.parts) / speed) })}
          </Text>
        ) : null}
      </View>
      {offline.kind === 'error' ? (
        <Text
          testID="explanation-offline-error"
          accessibilityLiveRegion="polite"
          style={[styles.status, { color: colors.listenSubtext }]}
        >
          {offline.error === 'network' ? t('listen.offlineNoInternet') : t('listen.offlineFailed')}
        </Text>
      ) : null}
    </View>
  );
}

function offlineLabel(offline: OfflineAudio, t: TFunction): string {
  switch (offline.kind) {
    case 'saving':
      return t('listen.offlineSaving', { done: offline.done, total: offline.total });
    case 'saved':
      return t('listen.offlineSaved');
    case 'error':
      return t('listen.offlineRetry');
    default:
      return t('listen.offlineSave');
  }
}

function statusText(audio: ExplanationAudio, t: TFunction): string {
  switch (audio.kind) {
    case 'loading':
      return t('listen.loading');
    case 'none':
      return t('listen.none');
    case 'error':
      return audio.error === 'network'
        ? t('listen.offline')
        : audio.error === 'rate_limited'
          ? t('listen.busy')
          : audio.error === 'session_expired'
            ? t('listen.signIn')
            : t('listen.failed');
    case 'ready': {
      if (!audio.started) return t('listen.hint');
      const p = audio.parts[audio.index];
      const name =
        p?.part === 'theory'
          ? t('listen.parts.theory')
          : p?.part === 'step'
            ? t('listen.parts.step', { n: p.ref })
            : t('listen.parts.wrong', { n: p?.ref });
      return audio.playing ? t('listen.now', { part: name }) : t('listen.paused', { part: name });
    }
    default:
      return t('listen.hint');
  }
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 18, fontWeight: '700' },
  body: { flex: 1, gap: 6, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '700' },
  status: { fontSize: 12 },
  track: {
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: radius.pill },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: radius.xs, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700' },
  length: { fontSize: 12, marginLeft: 'auto' },
});
