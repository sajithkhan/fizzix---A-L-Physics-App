/**
 * AD-10 · the exam-term glossary in generation prompts (ADR-0053).
 *
 * Every job that writes new learning content (model questions, explanations, answers to
 * students) builds its prompt with generationPrompt(): it takes the glossary as a required
 * argument, so a job cannot forget it. The glossary comes from pipeline_glossary(), which only
 * the service role may call. Jobs that read past papers (digitise) copy the printed words and
 * do not use it.
 */
import { z } from 'zod';

export const GlossaryEntry = z.object({ concept: z.string().min(1), term: z.string().min(1) });
export type GlossaryEntry = z.infer<typeof GlossaryEntry>;
const GlossaryList = z.array(GlossaryEntry);

/** Most terms a prompt carries; a longer glossary is cut (concepts in alphabetical order). */
export const MAX_PROMPT_TERMS = 400;

interface RpcClient {
  rpc(
    fn: 'pipeline_glossary',
    args: { p_subject: string; p_medium: string },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Loads the glossary for one subject and exam medium. Throws if it cannot be read. */
export async function loadGlossary(
  client: RpcClient,
  subject: string,
  medium: string,
): Promise<GlossaryEntry[]> {
  const { data, error } = await client.rpc('pipeline_glossary', {
    p_subject: subject,
    p_medium: medium,
  });
  if (error) throw new Error('glossary_unavailable');
  const parsed = GlossaryList.safeParse(data);
  if (!parsed.success) throw new Error('glossary_unavailable');
  return parsed.data;
}

/** A term may hold no line breaks or quote marks that would let it rewrite the prompt. */
function clean(text: string): string {
  return text
    .replace(/[\r\n\t"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The glossary as a block of prompt text, or '' when it is empty. */
export function glossaryBlock(entries: readonly GlossaryEntry[], mediumName: string): string {
  const lines = entries
    .slice(0, MAX_PROMPT_TERMS)
    .map((e) => `- ${clean(e.concept)}: "${clean(e.term)}"`)
    .filter((l) => !l.endsWith(': ""'));
  if (lines.length === 0) return '';
  return `Exam terms (Sri Lankan G.C.E. A/L, ${mediumName} medium). Always use these exact words
for these concepts, as the real paper does; never another word or a translation of your own:
${lines.join('\n')}`;
}

/** A generation prompt with the glossary in front of the task. */
export function generationPrompt(
  task: string,
  glossary: readonly GlossaryEntry[],
  mediumName: string,
): string {
  const block = glossaryBlock(glossary, mediumName);
  return block ? `${block}\n\n${task}` : task;
}
