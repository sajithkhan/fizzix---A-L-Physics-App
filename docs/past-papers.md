# Uploading past papers

How to add A/L Physics Paper I (MCQ) papers and marking schemes (AD-02, ADR-0035).

1. **Name each PDF** by year, medium and kind:
   - `2025_ta_paper1.pdf`: Tamil question paper
   - `2025_si_paper1.pdf`: Sinhala question paper
   - `2025_answers.pdf`: MCQ marking scheme (the same for both mediums)

   Only Paper I. PDFs only, up to 50 MB each.

2. **Upload** them in the Supabase dashboard (staging project): Storage → `past-papers` →
   open the `inbox` folder (create it the first time) → Upload files.

3. **Register** them: GitHub → Actions → **Register past papers** → Run workflow (branch
   `main`). Tick "Only check the files" to try it without moving anything.

4. **Read the summary** on the finished run. Each file shows one of:
   - ✓ Registered
   - ⚠ Registered, duplicate (this year and medium was uploaded before) or same file
   - ✗ Left in the inbox (name not understood, not a PDF, or not recorded). Fix it and run
     again.

Registered files move to a folder for their year. Uploads are never edited or deleted; every
registration is in the audit log.
