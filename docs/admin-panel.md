# Admin panel (apps/web)

The staff-only web panel. Today it has the **review queue** (AD-08): every past-paper draft
from the Digitise workflow waits here until a reviewer approves, corrects or rejects it
beside its scan. Only approved questions reach students. See ADR-0037.

## Give someone access

1. They create an account with email and password. Until an admin users screen exists, do
   it in the Supabase dashboard: **Authentication → Users → Add user → Create new user**
   (tick "Auto confirm").
2. Make them a reviewer (or `admin`) in **SQL Editor**:

   ```sql
   update public.profiles set role = 'reviewer'
   where id = (select id from auth.users where email = 'reviewer@example.com');
   ```

3. On first sign-in the panel asks them to scan a QR code with an authenticator app
   (Google Authenticator, Microsoft Authenticator…). Every later sign-in asks for the
   6-digit code. Without it the database refuses every review action.

If someone loses their phone, remove their factor in **Authentication → Users → (user) →
Multi-factor** and they set it up again on next sign-in.

## Run it against staging

```bash
cp apps/web/.env.example apps/web/.env.local   # then fill in the staging URL and anon key
pnpm install
pnpm --filter @fizzix/web dev                  # http://127.0.0.1:3000/admin
```

Only the project URL and the **anon** key go in `.env.local`. Never the service-role key.
The staging release pushes `supabase/config.toml`, which turns on authenticator-app MFA.

## Reviewing

- **Queue:** filter by reason, medium and year. Oldest first, then paper order.
- **Question:** the scan (or that year's marking scheme) on the left, the editable question
  on the right: text, five options (picture options are shown as pictures), the correct
  answer, topic and level.
- **Approve:** it goes live as it is. **Save and approve:** your corrections become a new
  version, which goes live; the first version is kept. **Reject:** give a reason; it never
  reaches students. Every action is in `audit_log`.
- **Redrawn diagram:** the staging release turns redrawn diagrams (`content/diagrams`,
  ADR-0038) into a new version with clean pictures. Compare them with the scan on the left,
  then approve. A live question keeps its old pictures until you do.
- After each action the next question in the same filters opens.
- If someone else changed the question meanwhile, your action is refused and the newest
  version is loaded, so nobody overwrites anyone.
- **Approve all N** (admins only): approves every question the queue shows for the chosen
  filters at once, after one confirmation. Questions without an answer, or with open
  student reports, stay in the queue. See ADR-0040.
- **Student reports** (AD-09): choose "Student reports" under Why. The list shows how many
  open reports each question has, most first. A question with 3 or more open reports is
  marked **Hidden**: it is out of new practice sets until you act on it. The question page
  lists each report's reason, note and the version the student saw (never who sent it).
  Correcting or rejecting the question closes its reports as fixed; approving it unchanged
  closes them as dismissed. See ADR-0041.

## Tests

- Unit: `pnpm --filter @fizzix/web test` (vitest).
- End to end: see `apps/web/e2e/README.md` (Playwright, local Supabase stack). CI runs it in
  the "E2E (web)" workflow.

## Challenge links (GU-01)

The web app also serves the public challenge page `/c/<token>` and
`/.well-known/assetlinks.json`, so a challenge link opens the installed app (Android App
Links) and the page otherwise. Set these in Vercel (Project → Settings → Environment
Variables), then redeploy:

| Name                   | Value                                                                  |
| ---------------------- | ---------------------------------------------------------------------- |
| `ANDROID_APP_PACKAGES` | `lk.fizzix.app.staging` (add `lk.fizzix.app` for the Play app)         |
| `ANDROID_CERT_SHA256`  | the certificate shown in the "Release to staging" summary (comma list) |
| `APP_SCHEME`           | `fizzix` (the "Open in the app" button; leave empty to hide it)        |

None is a secret. Without them the page still works; the link just opens in the browser.
The Play Store app's certificate (Play Console → App integrity) is added before launch.
