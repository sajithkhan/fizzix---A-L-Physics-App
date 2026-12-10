import { connectBilling, disconnectBilling, heldPurchases } from './billing';
import { loadPurchaseContext, verifyPurchase } from './subscribe';

export type RestoreResult =
  'restored' | 'none' | 'pending' | 'other_account' | 'unavailable' | 'network' | 'error';

/**
 * ST-51 · Restore purchase: asks Google Play which subscriptions this Google account holds and
 * sends each to the server (verify-purchase), which checks it with Google and records it for
 * this Fizzix account. Premium belongs to the account, not the phone, so after signing in on
 * a new phone it is usually there already; this repairs the rare case where a purchase never
 * reached the server. Also used by ST-46 after returning from Google Play's page.
 */
export async function restorePurchases(): Promise<RestoreResult> {
  const ctx = await loadPurchaseContext();
  if (!ctx.ok) return ctx.error === 'network' ? 'network' : 'error';
  if (!(await connectBilling())) return 'unavailable';
  try {
    const held = await heldPurchases(ctx.context.product_id);
    if (held.length === 0) return ctx.context.premium ? 'restored' : 'none';
    let result: RestoreResult = 'none';
    for (const p of held) {
      if (p.state === 'pending') {
        result = 'pending';
        continue;
      }
      const verified = await verifyPurchase(p.purchaseToken, ctx.context.product_id);
      if (verified.ok) {
        if (verified.premium) return 'restored';
        continue;
      }
      switch (verified.error) {
        case 'purchase_other_account':
        case 'purchase_in_use':
          result = 'other_account';
          break;
        case 'purchase_pending':
          result = 'pending';
          break;
        case 'network':
          return 'network';
        default:
          if (result === 'none') result = 'error';
      }
    }
    return result;
  } finally {
    await disconnectBilling();
  }
}
