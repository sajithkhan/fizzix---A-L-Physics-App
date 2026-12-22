# Past papers read by hand (ADR-0039)

Each `<year>.json` holds one year's Paper I, read from the scanned papers and the official
marking scheme instead of with the Claude API. The staging release imports every question
as a **draft** (`pnpm --filter @fizzix/diagrams import-papers`), so it waits in the review
queue like a digitised one. Questions already imported are skipped.

```json
{
  "year": 2021,
  "read_by": "claude-opus-5-5",
  "questions": [
    {
      "number": 1,
      "answer": 3,
      "topic": "1.3",
      "difficulty": 2,
      "ta": { "stem": "…", "options": ["…", "…", "…", "…", "…"] },
      "si": { "stem": "…", "options": [null, null, null, null, null] }
    }
  ]
}
```

- `answer` comes from the marking scheme, `topic` is a syllabus code (unit.topic) and
  `difficulty` is 1 (easy) to 3 (hard). They are the same in both mediums.
- `null` for an option means a picture option: its drawing is
  `content/diagrams/<year>/<medium>/qNN/option-N.svg`. A question's diagram is its
  `diagram.svg` there. Pictures are stored with the hashed names of ADR-0038, so the redraw
  step finds nothing more to change.
- A question can leave out a medium (`ta` or `si`) when that paper is missing.
- The tests check every file here: numbers, answers, scripts, five options, and that each
  picture option has its drawing and no option has both words and a drawing.
