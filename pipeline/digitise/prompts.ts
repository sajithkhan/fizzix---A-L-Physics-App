/**
 * AD-03 · Versioned prompts for reading past papers (ADR-0036).
 * Change a prompt → bump its version. The version is stored with every question version
 * (question_versions.prompt_version), so a review can tell which prompt read a question.
 */

export const ANSWER_KEY_PROMPT = {
  version: 'answer-key.v1',
  text: `This is one page of an official Sri Lankan G.C.E. A/L Physics marking scheme.
The scheme may hold several parts; only Paper I (the 50 multiple-choice questions) matters.

If this page shows the Paper I MCQ answer key (question numbers 1 to 50, each with the
correct option 1 to 5), read every pair. Some keys print a question as "ALL" (all options
accepted) or with two options (for example "1, 5"): give those exactly as printed.

Reply with JSON only, no other text:
{"found": true, "answers": {"1": 3, "2": 4, "32": "ALL", "39": [1, 5]}}
or, if this page has no Paper I answer key:
{"found": false, "answers": {}}`,
};

export const EXTRACT_PROMPT = {
  version: 'extract-questions.v1',
  text: (medium: 'Tamil' | 'Sinhala') =>
    `This is one scanned page of an official Sri Lankan G.C.E. A/L Physics exam, ${medium} medium.
The file may hold Paper I (50 numbered multiple-choice questions, five options (1) to (5)
each) followed by Paper II (structured and essay questions).

1. Say what the page is: "cover" (instructions, no questions), "mcq" (Paper I questions) or
   "other" (Paper II or anything after Paper I).
2. For "mcq", read every question that starts on this page, in order:
   - "number": the printed question number.
   - "stem": the question text exactly as printed, in ${medium} (Unicode, never legacy font
     codes). Keep symbols, units, subscripts and superscripts as Unicode (m s⁻¹, 10⁻³, θ₁,
     √, π, Ω, μ). Write fractions as a/b. Keep (A), (B), (C) statements on their own lines.
   - "options": exactly five, in order (1) to (5). Each is {"text": "..."} for an option in
     words or numbers, or {"figure": box} when the option is a drawing (graph, circuit,
     diagram).
   - "diagram": the box of the question's own figure, if it has one, else null.
   - "continues": true if the question carries on onto the next page.
   A box is {"x0": , "y0": , "x1": , "y1": }: the left, top, right and bottom edges of the
   drawing as fractions of the page width and height (0 to 1, from the top-left corner).
   Include the drawing's labels; leave out the question text and the option numbers.
3. If a question started on an earlier page and finishes here, give it again with the same
   number and only the part on this page.

Reply with JSON only, no other text:
{"page": "mcq", "questions": [{"number": 7, "stem": "...", "options": [{"text": "..."}, {"figure": {"x0": 0.1, "y0": 0.5, "x1": 0.3, "y1": 0.6}}, ...], "diagram": null, "continues": false}]}`,
};

export const TAG_PROMPT = {
  version: 'tag-questions.v1',
  text: (topics: string, questions: string) =>
    `You are tagging past-paper questions of the Sri Lankan G.C.E. A/L Physics exam.

Topics of the syllabus (code: name):
${topics}

For each question below, choose the one topic it mainly tests, and a difficulty:
1 = one idea or a direct recall, 2 = two steps or two ideas, 3 = several steps, an unusual
setting, or a common trap.

Questions:
${questions}

Reply with JSON only, no other text, one entry per question:
{"tags": [{"number": 1, "topic": "1.3", "difficulty": 1}]}`,
};
