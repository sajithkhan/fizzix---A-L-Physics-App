# ADR-0046: Opening a challenge link

- Status: Accepted
- Date: 2026-12-30
- Story: GU-01

## Context

A challenge link (ADR-0045) must open the app when it is installed and otherwise a mobile web
page that shows the sender's first name, "VS", the score and time to beat, the unit and three
rules. An expired or invalid link shows a friendly message and a download button.

## Decision

- `get_challenge(token)` is callable by `anon` and `authenticated`. For a live link it returns
  the first word of the sender's display name only, score, total, server time, unit names,
  medium and expiry, plus the app name and download link. It never returns ids, questions,
  answers, a username, a surname or a phone number. An unknown, malformed or expired link
  returns `{status, app_name, download_url}` instead of an error, so the page can offer the
  app. The shared `ChallengeInvite` contract is strict.
- Web: `apps/web` `/c/<token>`, server-rendered with the anon key, not cached, `noindex`,
  English page text and the unit in the challenge's medium, light and dark.
- App: route `/c/[token]` shows the same invite. Android App Links (`intentFilters` with
  `autoVerify` for `https://<brand webHost>/c/`) open it from WhatsApp when the site's
  `/.well-known/assetlinks.json` lists the package and signing certificate. Those come from
  Vercel environment variables (`ANDROID_APP_PACKAGES`, `ANDROID_CERT_SHA256`); the staging
  release prints its certificate. Until they are set, the page's "Open in the app" button
  (an Android `intent://` link to the app scheme, `APP_SCHEME`) opens the app instead.
- Playing the challenge (in the browser: GU-02; in the app: later) is not part of GU-01; both
  screens say it arrives in the next update.

## Consequences

- The App Link host is the brand's `webHost` (`APP_LINK_HOST` overrides it). It must match
  `brand_config.share_base_url`; production needs both set to its own domain.
