// ST-44 · POST /functions/v1/verify-purchase  { purchase_token, product_id } → plan state.
// Secrets (supabase secrets set): GOOGLE_PLAY_SERVICE_ACCOUNT (service account JSON key),
// PLAY_PACKAGE_NAME (e.g. lk.fizzix.app). Without them the function answers
// billing_not_configured and records nothing (ADR-0029).
import { AppError, createHandler, stageError } from '../_shared/handler.ts';
import { readEnv, serviceClient, userDeps } from '../_shared/runtime.ts';
import { createPlayClient, parseServiceAccount } from '../_shared/google-play.ts';
import { sha256Hex, verifyPurchaseSpec } from './verify-purchase.ts';

const env = readEnv();
const admin = serviceClient(env);
const account = parseServiceAccount(Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT'));
const packageName = Deno.env.get('PLAY_PACKAGE_NAME');

async function configString(key: string, fallback: string): Promise<string> {
  const { data } = await admin.from('app_config').select('value').eq('key', key).maybeSingle();
  return typeof data?.value === 'string' ? data.value : fallback;
}

Deno.serve(
  createHandler(
    verifyPurchaseSpec({
      play: account && packageName ? createPlayClient({ account, packageName }) : null,
      productId: await configString('play_product_id', 'premium'),
      basePlanId: await configString('play_base_plan_id', 'monthly'),
      sha256Hex,
      async record(userId, tokenHash, status, periodEnd) {
        const { data, error } = await admin.rpc('edge_record_play_subscription', {
          p_user: userId,
          p_token_hash: tokenHash,
          p_status: status,
          p_period_end: periodEnd,
        });
        if (error) {
          if (error.message === 'purchase_in_use') {
            throw new AppError('purchase_in_use');
          }
          throw stageError('record_subscription', error.code);
        }
        return data === true;
      },
      now: () => Date.now(),
    }),
    userDeps(admin),
  ),
);
