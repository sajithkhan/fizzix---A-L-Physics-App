import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { optionText, unitName, type ModelPaperPreview, type MyUnit } from '@fizzix/shared';
import { PrimaryButton } from '@/components/primary-button';
import { PaperShare } from './paper-share';
import { PaperPrint } from './paper-print';
import { TextButton } from '@/components/text-button';
import { QuestionPicture } from '@/features/practice/question-picture';
import { useQuestionPictures } from '@/features/practice/question-pictures';
import { radius, space, useTheme } from '@/theme';

/**
 * ST-31 · the preview of a new paper (Screen 8, "ready"): the paper header (number, time,
 * total), what each unit gave and the first question. No answers: they come only after an
 * attempt (ST-32). "Change choices" goes back to the builder with the choices kept.
 */
export function PaperPreview(props: {
  paper: ModelPaperPreview;
  units: MyUnit[];
  medium: string;
  formatTime(minutes: number): string;
  onRebuild(): void;
  /** ST-32 · "Write now": sit the paper with the timer. */
  onStart(): void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { paper, units, medium, formatTime, onRebuild, onStart } = props;
  const time = formatTime(paper.minutes);
  const first = paper.first;
  const pictures = useQuestionPictures(first);
  const uri = (path: string) =>
    pictures.state.status === 'ready' ? pictures.state.urls[path] : undefined;

  return (
    <View testID="paper-preview" style={styles.root}>
      <View
        testID="paper-ready"
        accessible
        accessibilityRole="alert"
        style={[
          styles.ready,
          { backgroundColor: colors.correctBg, borderColor: colors.correctBorder },
        ]}
      >
        <Text style={[styles.readyTitle, { color: colors.correctText }]}>✓ {t('paper.ready')}</Text>
        <Text style={[styles.readyMeta, { color: colors.correctText }]}>
          {t('paper.readyMeta', { total: paper.total, time })}
        </Text>
      </View>

      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.surfaceBorder },
        ]}
      >
        <View testID="paper-header" style={[styles.sheetHead, { borderBottomColor: colors.text }]}>
          <Text testID="paper-number" style={[styles.number, { color: colors.text }]}>
            {t('paper.number', { number: paper.number })}
          </Text>
          <Text style={[styles.headMeta, { color: colors.textMuted }]}>
            {t('paper.header', { time, total: paper.total })}
          </Text>
        </View>

        {paper.units.map((row, i) => {
          const unit = units.find((u) => u.unitId === row.unit_id);
          const name = unit ? unitName(unit.names, medium, unit.position) : '';
          const level =
            row.difficulty === null
              ? t('paper.mixed')
              : t('paper.summaryLevel', { level: row.difficulty });
          const short = row.served < row.requested;
          return (
            <View key={row.unit_id} testID={`paper-summary-${i + 1}`} style={styles.summaryRow}>
              <Text style={[styles.summaryName, { color: colors.text }]}>{name}</Text>
              <Text style={[styles.summaryMeta, { color: short ? colors.text : colors.textMuted }]}>
                {short
                  ? t('paper.summaryShort', {
                      served: row.served,
                      requested: row.requested,
                      level,
                    })
                  : t('paper.summaryRow', { served: row.served, level })}
              </Text>
            </View>
          );
        })}

        <View style={[styles.first, { borderTopColor: colors.surfaceBorder }]}>
          <Text testID="paper-first-stem" style={[styles.stem, { color: colors.text }]}>
            {t('paper.firstStem', { stem: first.stem })}
          </Text>
          {first.diagram_path && uri(first.diagram_path) ? (
            <QuestionPicture
              testID="paper-first-diagram"
              uri={uri(first.diagram_path)!}
              accessibilityLabel={t('paper.diagramA11y')}
            />
          ) : null}
          {pictures.state.status === 'loading' ? (
            <ActivityIndicator testID="paper-first-pictures-loading" color={colors.primary} />
          ) : null}
          {first.options.map((option, i) => {
            const n = i + 1;
            const text = optionText(option);
            const imageUri = typeof option === 'string' ? undefined : uri(option.image);
            return (
              <View key={n} style={styles.option}>
                <Text
                  testID={`paper-first-option-${n}`}
                  style={[styles.optionText, { color: colors.text }]}
                >
                  {text === null ? t('paper.optionPicture', { n }) : t('paper.option', { n, text })}
                </Text>
                {imageUri ? (
                  <QuestionPicture
                    testID={`paper-first-option-${n}-image`}
                    uri={imageUri}
                    compact
                    accessibilityLabel={t('paper.optionPictureA11y', { n })}
                  />
                ) : null}
              </View>
            );
          })}
        </View>

        {paper.total > 1 ? (
          <Text testID="paper-more" style={[styles.more, { color: colors.textMuted }]}>
            {t('paper.more', { count: paper.total - 1 })}
          </Text>
        ) : null}
      </View>

      <PrimaryButton testID="paper-start" label={t('paper.start')} onPress={onStart} />
      <PaperShare paper={paper} time={time} />
      <PaperPrint paper={paper} units={units} medium={medium} formatTime={formatTime} />
      <TextButton testID="paper-rebuild" label={t('paper.rebuild')} onPress={onRebuild} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  ready: { borderWidth: 1, borderRadius: radius.lg, padding: 14, gap: 2 },
  readyTitle: { fontSize: 16, fontWeight: '700' },
  readyMeta: { fontSize: 13 },
  sheet: { borderWidth: 1, borderRadius: 6, padding: 16, gap: 10 },
  sheetHead: { alignItems: 'center', gap: 2, paddingBottom: 10, borderBottomWidth: 2 },
  number: { fontSize: 16, fontWeight: '700' },
  headMeta: { fontSize: 12 },
  summaryRow: { gap: 2 },
  summaryName: { fontSize: 14, fontWeight: '600' },
  summaryMeta: { fontSize: 13 },
  first: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  stem: { fontSize: 14, lineHeight: 22 },
  option: { gap: 4 },
  optionText: { fontSize: 14, lineHeight: 21 },
  more: { fontSize: 12, textAlign: 'center' },
});
