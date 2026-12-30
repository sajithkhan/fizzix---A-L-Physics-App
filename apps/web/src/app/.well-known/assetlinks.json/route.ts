import { assetLinks } from '@/lib/challenge';

// GU-01 · Android App Links: lets the installed app open this site's challenge links. The app
// packages and signing certificate fingerprints come from the deployment's environment.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    assetLinks(process.env.ANDROID_APP_PACKAGES, process.env.ANDROID_CERT_SHA256),
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
