import { connectBilling, disconnectBilling, heldPurchases } from './billing';
import { loadPurchaseContext, verifyPurchase } from './subscribe';

/**
 * ST-46 · after the student comes back from Google Play's subscriptions page, ask the server
 * to check the purchase with Google again, so a cancel (or a fixed payment) shows at once.
 * The server records what Google says; nothing here decides Premium.
 */
export async function refreshFromPlay(): Promise<void> {
  const ctx = await loadPurchaseContext();
  if (!ctx.ok) return;
  if (!(await connectBilling())) return;
  try {
    const held = await heldPurchases(ctx.context.product_id);
    for (const p of held) {
      if (p.state === 'purchased') await verifyPurchase(p.purchaseToken, ctx.context.product_id);
    }
  } finally {
    await disconnectBilling();
  }
}
