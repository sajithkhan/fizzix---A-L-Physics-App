# Hand-written explanations (ADR-0042)

Each `<year>.json` holds explanations for that year's Paper I, written without the Claude API.
The staging release stores them (`pnpm --filter @fizzix/diagrams write-explanations`) for the
past-paper questions with the same year, medium and number, only while the answer is still
the one below.

```json
{
  "year": 2021,
  "written_by": "claude-opus-5-5",
  "questions": [
    {
      "number": 1,
      "answer": 2,
      "ta": {
        "theory": "…",
        "formula": "…",
        "steps": ["…", "…"],
        "wrong_options": { "1": "…", "3": "…", "4": "…", "5": "…" },
        "what_if": { "1": "…", "3": "…", "4": "…", "5": "…" }
      },
      "si": { "…": "the same parts in Sinhala" }
    }
  ]
}
```

- `answer` must match `content/papers/<year>.json` when that file exists.
- `wrong_options` and `what_if` name every wrong option and never the answer.
- `formula` is optional. A question can leave out a medium.
