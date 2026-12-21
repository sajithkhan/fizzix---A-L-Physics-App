# ADR-0038: Redrawn past-paper diagrams

- Status: Accepted
- Date: 2026-12-23
- Story: AD-08 follow-up (picture quality of AD-03 imports)

## Context

AD-03 imports each past-paper diagram and picture option as a crop of the scanned paper.
The crops are blurred, carry scanner marks and are hard to read on a phone. Redrawing them
with the Claude API would cost credits for every paper. The drawings are few (about 25
questions a paper), so they can be redrawn by hand once, checked against the scan, and kept
in the repository like any other content.

## Decision

- **Source**: clean SVG drawings in `content/diagrams/<year>/<medium>/qNN/` named
  `diagram.svg` and `option-N.svg`, one folder per question and medium (Tamil and Sinhala
  labels differ). They are plain, self-contained SVG (no scripts, links or embedded images;
  checked by the tests). `content/diagrams/tools/` keeps the generator used to draw them.
- **Rendering**: `@resvg/resvg-js` renders each SVG to a PNG at twice its size on a white
  background, with only the fonts kept in `content/diagrams/fonts` (Liberation, Noto Sans
  Tamil and Sinhala; SIL Open Font License), so every machine draws the same picture. The app
  is unchanged: it shows PNGs as before.
- **Names**: pictures are stored in the question's folder with a hash of the drawing,
  `<question id>/diagram-r1a2b3c4d.png` and `<question id>/option-N-r1a2b3c4d.png`. The same
  drawing is never stored twice; a changed drawing never overwrites a picture that an older
  version points at.
- **New version, then review**: the staging release runs `pnpm --filter @fizzix/diagrams
apply`, which uploads the pictures and calls `pipeline_redraw_pictures` (service role
  only). It makes a new question version with the same stem, answer and explanation and the
  new pictures, and opens a `new_diagram` review item. A live question stays on its approved
  version until a reviewer approves the redrawing; a draft is reviewed as usual and the
  reviewer sees the latest version. The same drawings again make no new version.
- A drawing replaces only a **picture** option, never words: if the import read an option as
  words, the step reports `option_is_text` for the reviewer to look at. Questions not yet
  imported are skipped and listed in the job summary.

## Consequences

- Redrawing a paper is a pull request of SVG files: reviewable, versioned, and free of API
  cost. Each redrawn question still passes a reviewer before students see it.
- Fonts or renderer changes alter every picture: bump `RENDER_VERSION` in
  `content/diagrams/src/layout.ts` so the release stores the new pictures as new versions.
- Old pictures stay in storage while older versions point at them.
