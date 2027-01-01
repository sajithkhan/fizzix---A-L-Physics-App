/**
 * ST-62 · Sri Lankan settings in generated questions (ADR-0056).
 *
 * A job that writes a variant of a past-paper question (AD-04) may retell it in a Sri Lankan
 * setting. It loads the settings and the blocked real names with loadQuestionSettings()
 * (pipeline_question_settings, service role only), puts settingBlock() in its prompt, stores the
 * setting's slug as the version's context_tag, and drops any result that checkGenerated()
 * refuses. The server refuses to put a question with a blocked name live in any case.
 */
import {
  findBlockedNames,
  PromptSettings,
  type QuestionContext,
} from '../../supabase/functions/_shared/fizzix-shared/contracts/question-settings.ts';

export type { PromptSettings, QuestionContext };

interface RpcClient {
  rpc(
    fn: 'pipeline_question_settings',
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Loads the settings and blocked names. Throws if they cannot be read. */
export async function loadQuestionSettings(client: RpcClient): Promise<PromptSettings> {
  const { data, error } = await client.rpc('pipeline_question_settings');
  if (error) throw new Error('settings_unavailable');
  const parsed = PromptSettings.safeParse(data);
  if (!parsed.success) throw new Error('settings_unavailable');
  return parsed.data;
}

/** No line breaks or quote marks that would let a stored value rewrite the prompt. */
function clean(text: string): string {
  return text
    .replace(/[\r\n\t"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The prompt text for one setting. "textbook" (or an unknown slug) keeps plain wording. The
 * rules on real names are always included.
 */
export function settingBlock(settings: PromptSettings, slug: string): string {
  const context = settings.contexts.find((c) => c.slug === slug && c.slug !== 'textbook');
  const lines: string[] = [];
  if (context) {
    lines.push(
      `Setting: ${clean(context.name)}. ${clean(context.guidance)}`,
      'Tell the question in this everyday Sri Lankan setting, but test exactly the same concept',
      'and syllabus outcome as the source question. The setting must not change the physics,',
      'the numbers that matter or the answer, and must not make the question longer or harder',
      'to read. Drop the setting rather than bend the physics to fit it.',
    );
  } else {
    lines.push('Setting: none. Keep plain textbook wording, as in the past paper.');
  }
  lines.push(
    'Never name a real person, brand, company, shop or school. Use roles instead',
    '("a student", "a bus driver", "a shop").',
  );
  const names = settings.blocked_names.map(clean).filter(Boolean);
  if (names.length > 0) lines.push(`Never use these names: ${names.join('; ')}.`);
  return lines.join('\n');
}

/** A generated question's text, checked before it is stored: the blocked names it uses. */
export function checkGenerated(
  settings: PromptSettings,
  stem: string,
  options: readonly string[],
): { ok: true } | { ok: false; names: string[] } {
  const names = findBlockedNames([stem, ...options].join('\n'), settings.blocked_names);
  return names.length === 0 ? { ok: true } : { ok: false, names };
}
