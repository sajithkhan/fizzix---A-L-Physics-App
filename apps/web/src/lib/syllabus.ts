'use client';

import { supabase } from './supabase';

export type TopicChoice = { code: string; label: string };

type UnitRow = {
  position: number;
  names: Record<string, string>;
  topics: { position: number; names: Record<string, string>; in_syllabus: boolean }[];
};

/** Every syllabus topic as "8.4 Name", in syllabus order, for the topic picker. */
export async function loadTopics(): Promise<TopicChoice[]> {
  const { data } = await supabase()
    .from('units')
    .select('position, names, topics(position, names, in_syllabus)')
    .order('position');
  return ((data ?? []) as UnitRow[]).flatMap((u) =>
    [...u.topics]
      .sort((a, b) => a.position - b.position)
      .map((t) => {
        const code = `${u.position}.${t.position}`;
        const name = t.names.en ?? t.names.ta ?? '';
        return { code, label: `${code} ${name}${t.in_syllabus ? '' : ' (out of syllabus)'}` };
      }),
  );
}
