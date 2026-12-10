import { PurchaseContext, VerifyPurchaseResult, toErrorCode } from '@fizzix/shared';
import { callFunction } from '@/lib/functions';
import { getSupabase } from '@/lib/supabase';
import { toLoadError } from '@/lib/errors';

export type ContextError = 'session_expired' | 'network' | 'internal';

/** ST-44 · product, base plan and account id for a purchase; also whether already Premium. */
export async function loadPurchaseContext(): Promise<
  { ok: true; context: PurchaseContext } | { ok: false; error: ContextError }
> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'network' };
  try {
    const { data, error } = await supabase.rpc('play_purchase_context');
    if (error) {
      if (toErrorCode(error) === 'not_authenticated')
        return { ok: false, error: 'session_expired' };
      return { ok: false, error: toLoadError(error) === 'network' ? 'network' : 'internal' };
    }
    const parsed = PurchaseContext.safeParse(data);
    return parsed.success ? { ok: true, context: parsed.data } : { ok: false, error: 'internal' };
  } catch (e) {
    return { ok: false, error: toLoadError(e) === 'network' ? 'network' : 'internal' };
  }
}

/** What the Premium screen can say when confirming fails (premium.buy.errors.*). */
export type VerifyError =
  | 'purchase_pending'
  | 'invalid_purchase'
  | 'purchase_in_use'
  | 'purchase_other_account'
  | 'billing_not_configured'
  | 'rate_limited'
  | 'session_expired'
  | 'network'
  | 'internal';

/** Sends the purchase token to the server, which checks it with Google before opening Premium. */
export async function verifyPurchase(
  purchaseToken: string,
  productId: string,
): Promise<{ ok: true; premium: boolean } | { ok: false; error: VerifyError }> {
  const result = await callFunction<unknown>('verify-purchase', {
    purchase_token: purchaseToken,
    product_id: productId,
  });
  if (!result.ok) {
    switch (result.code) {
      case 'purchase_pending':
      case 'invalid_purchase':
      case 'purchase_in_use':
      case 'purchase_other_account':
      case 'billing_not_configured':
      case 'rate_limited':
      case 'network':
        return { ok: false, error: result.code };
      case 'not_authenticated':
      case 'signed_in_elsewhere':
        return { ok: false, error: 'session_expired' };
      default:
        return { ok: false, error: 'internal' };
    }
  }
  const parsed = VerifyPurchaseResult.safeParse(result.data);
  return parsed.success
    ? { ok: true, premium: parsed.data.premium }
    : { ok: false, error: 'internal' };
}

/**
 * ST-45 · the mobile networks whose billing Google Play offers here (public
 * app_config.payment_carriers), for the "pay by reload" help. [] when not set or not loaded:
 * the help then speaks of "your mobile network" without names.
 */
export async function loadPaymentCarriers(): Promise<string[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', 'payment_carriers')
      .maybeSingle();
    if (error || !data) return [];
    const value = (data as { value: unknown }).value;
    return Array.isArray(value)
      ? value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 6)
      : [];
  } catch {
    return [];
  }
}
