// ST-52 · POST /functions/v1/play-notifications — Google Play real-time developer
// notifications via Cloud Pub/Sub push (ADR-0032). Public (verify_jwt = false): the caller is
// Google, checked by its OIDC token instead.
// Secrets: GOOGLE_PLAY_SERVICE_ACCOUNT, PLAY_PACKAGE_NAME (as verify-purchase),
// PUBSUB_PUSH_AUDIENCE and PUBSUB_PUSH_SERVICE_ACCOUNT (the push subscription's settings).
// Without the Pub/Sub ones every call is refused.
import { AppError, createPublicHandler, stageError } from '../_shared/handler.ts';
import { publicDeps, readEnv, serviceClient } from '../_shared/runtime.ts';
import { createPlayClient, parseServiceAccount } from '../_shared/google-play.ts';
import { bearerToken, createGoogleOidcVerifier } from '../_shared/google-oidc.ts';
import { sha256Hex } from '../verify-purchase/verify-purchase.ts';
import { playNotificationsSpec } from './play-notifications.ts';

const env = readEnv();
const admin = serviceClient(env);
const account = parseServiceAccount(Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT'));
const packageName = Deno.env.get('PLAY_PACKAGE_NAME') ?? null;
const audience = Deno.env.get('PUBSUB_PUSH_AUDIENCE');
const pushAccount = Deno.env.get('PUBSUB_PUSH_SERVICE_ACCOUNT');
const oidc =
  audience && pushAccount ? createGoogleOidcVerifier({ audience, email: pushAccount }) : null;

const { data: productRow } = await admin
  .from('app_config')
  .select('value')
  .eq('key', 'play_product_id')
  .maybeSingle();

Deno.serve(
  createPublicHandler(
    playNotificationsSpec({
      play: account && packageName ? createPlayClient({ account, packageName }) : null,
      packageName,
      productId: typeof productRow?.value === 'string' ? productRow.value : 'premium',
      verifyCaller: async (req) => {
        const token = bearerToken(req);
        return !!oidc && !!token && (await oidc.verify(token));
      },
      sha256Hex,
      async owner(tokenHash, linkedHash, accountId) {
        const { data, error } = await admin.rpc('edge_play_owner', {
          p_token_hash: tokenHash,
          p_linked_hash: linkedHash,
          p_account_id: accountId,
        });
        if (error) throw stageError('play_owner', error.code);
        return typeof data === 'string' ? data : null;
      },
      async record(userId, tokenHash, status, periodEnd) {
        const { data, error } = await admin.rpc('edge_record_play_subscription', {
          p_user: userId,
          p_token_hash: tokenHash,
          p_status: status,
          p_period_end: periodEnd,
        });
        if (error) {
          if (error.message === 'purchase_in_use') throw new AppError('purchase_in_use');
          throw stageError('record_subscription', error.code);
        }
        return data === true;
      },
      async voidPurchase(tokenHash) {
        const { error } = await admin.rpc('edge_void_play_subscription', {
          p_token_hash: tokenHash,
        });
        if (error) throw stageError('void_subscription', error.code);
      },
    }),
    publicDeps,
  ),
);
