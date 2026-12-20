# ADR-0035: Past paper uploads

- Status: Accepted
- Date: 2026-12-20
- Story: AD-02

## Context

The question bank starts from real A/L Physics Paper I (MCQ) papers, in Tamil and Sinhala,
with their marking schemes. An admin needs to upload them by year and medium, keep the
original files, and see when a year and medium is uploaded twice. The admin web panel is a
Phase 2 item. The content pipeline is planned as TypeScript scripts run from GitHub Actions.

## Decision

- **Uploading.** The admin drops PDFs into the `inbox/` folder of the private `past-papers`
  bucket in the Supabase dashboard, then runs the **Register past papers** workflow. This
  needs no new app screens and no new tools on the admin's computer. The file name says what
  the file is: `2026_ta_paper1.pdf`, `2026_si_paper1.pdf`, `2026_answers.pdf` (common variants
  like `sin`, `tamil`, `phy`, `mcq`, `marking_scheme` are accepted). Only Paper I is taken.
- **Bucket.** `past-papers` is private, PDF only, 50 MB per file. Reviewers and admins can
  open the files (they digitise them in AD-03). Students and visitors cannot. There are no
  insert, update or delete policies, so only the service role writes.
- **The pipeline** (`pipeline/papers`, Deno, the same `supabase-js` version as the Edge
  Functions, so no new dependency) handles each inbox file: it checks the name and the PDF
  header, computes a sha-256, moves the file to `<year>/<id>.pdf`, and calls
  `pipeline_register_past_paper`. If recording fails, the file goes back to the inbox, so
  nothing is lost. Bad files stay in the inbox. The job summary lists every file. A dry-run
  option only checks the files.
- **Service key.** The workflow reads the staging service key with the Supabase CLI
  (`SUPABASE_ACCESS_TOKEN`, already a GitHub secret) and masks it. It is never stored in the
  repo or as a new secret.
- **`past_papers` table.** It holds year, medium (`ta`/`si`, null for a marking scheme, which
  is the same for both mediums), part (`mcq`), kind (`paper`/`answers`), path, original name,
  size and sha-256. Only `pipeline_register_past_paper` writes it, and only the service role
  can call that function. Each registration is written to `audit_log` with the GitHub user
  who ran it.
- **Duplicates are flagged, not refused** (AC2). A second upload for the same year, medium
  and kind is stored with `duplicate_of` pointing at the first. An identical file (same
  sha-256) also gets `same_file_as`. The admin decides which file to use in AD-03.
- **Rows are permanent.** A trigger refuses update and delete, so the table is a record of
  what was received.

## Consequences

- When the admin panel arrives (Phase 2), it can upload to the same inbox, or call the same
  function through an Edge Function. The table and bucket stay the same.
- Production needs its own target in the workflow before launch, like the staging release.
- The local pgTAP storage stub now has the bucket's `file_size_limit` and
  `allowed_mime_types` columns, as hosted Supabase does.
