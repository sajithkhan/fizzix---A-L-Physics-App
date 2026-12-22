# Redrawn past-paper diagrams (ADR-0038)

Clean drawings that replace the scanned crops of past-paper diagrams and picture options.

```
content/diagrams/
  2026/ta/q19/diagram.svg       Tamil paper, question 19, its diagram
  2026/ta/q30/option-1.svg      Tamil paper, question 30, picture option 1 (… option-5.svg)
  2026/si/…                     the same questions in the Sinhala paper
  2025/…, 2024/…, 2023/…, 2022/…  the 2025, 2024, 2023 and 2022 papers, laid out the same way
  fonts/                        the only fonts used to render (SIL Open Font License)
  src/                          the release step (render, upload, new version)
  tools/draw_<year>.py          the generator each year's drawings were made with
  tools/shape.py                turns Tamil and Sinhala labels into outlines
```

- Every question that redraws options redraws all five. Tamil and Sinhala cover the same
  questions (checked by `pnpm --filter @fizzix/diagrams test`, which also renders every
  drawing).
- The staging release stores them: each redrawn question gets a new version that waits in
  the review queue under **Redrawn diagram**. Students keep the approved version until a
  reviewer approves it.
- To change a drawing, edit the SVG (or the generator and run it again:
  `python3 -I tools/draw_2026.py ta 19`), open a pull request, then run the staging release.
- Tamil and Sinhala labels are stored as outlines, not text: the renderer misplaces some of
  their vowel signs (for example ெ in வெப்பநிலை, ා in වාතය). The generators call
  `tools/shape.py`, which shapes them with HarfBuzz using the bundled fonts. Install its two
  Python packages first: `pip install -r tools/requirements.txt`. The test suite fails if a
  Tamil or Sinhala `<text>` label is committed.
