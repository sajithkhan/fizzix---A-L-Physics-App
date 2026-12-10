/**
 * ST-44 · POST /functions/v1/verify-purchase  { purchase_token, product_id } → plan state.
 * ADR-0029. Signed in; follows _shared/handler.ts.
 *
 *   verify token → validate input → rate limit (20 / hour) → ask Google about the token
 *   → right product, base plan and account? → record (token stored as a sha-256 hash)
 *   → acknowledge with Google (else Google refunds after 3 days) → { premium, status, period_end }
 *
 * Premium opens only here, after Google confirms the purchase. A token bought on another
 * account, for another product, or still waiting for payment does not open Premium.
 */
import { z } from 'zod';
import { AppError, type FunctionSpec } from '../_shared/handler.ts';
import type { PlayClient, PlaySubscription } from '../_shared/google-play.ts';

export const VerifyPurchaseInput = z
  .object({
    // Play purchase tokens are long opaque strings of letters, digits, '.', '-', '_'.
    purchase_token: z
      .string()
      .min(10)
      .max(4096)
      .regex(/^[A-Za-z0-9._\-:]+$/),
    product_id: z.string().min(1).max(64),
  })
  .strict();

export const SubscriptionStatus = z.enum(['active', 'grace', 'on_hold', 'cancelled', 'expired']);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatus>;

export const VerifyPurchaseOutput = z
  .object({
    premium: z.boolean(),
    status: SubscriptionStatus,
    period_end: z.string(),
  })
  .strict();

export interface VerifyPurchaseDeps {
  /** null when the Play secrets are not set: billing_not_configured, nothing recorded. */
  play: PlayClient | null;
  productId: string;
  basePlanId: string;
  /** Hex sha-256 (also used for the account id and the stored token hash). */
  sha256Hex(value: string): Promise<string>;
  /** Records the purchase; throws AppError('purchase_in_use') for another account's token. */
  record(
    userId: string,
    tokenHash: string,
    status: SubscriptionStatus,
    periodEnd: string,
  ): Promise<boolean>;
  now(): number;
}

/** Google's subscription state → ours. null: not a purchase that may be recorded. */
export function toStatus(state: string): SubscriptionStatus | 'pending' | null {
  switch (state) {
    case 'SUBSCRIPTION_STATE_ACTIVE':
      return 'active';
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
      return 'grace';
    case 'SUBSCRIPTION_STATE_CANCELED':
      return 'cancelled';
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
      return 'on_hold';
    case 'SUBSCRIPTION_STATE_EXPIRED':
      return 'expired';
    case 'SUBSCRIPTION_STATE_PENDING':
      return 'pending';
    default:
      return null;
  }
}

function lineItemFor(sub: PlaySubscription, productId: string) {
  return sub.lineItems.find((item) => item.productId === productId);
}

export function verifyPurchaseSpec(
  deps: VerifyPurchaseDeps,
): FunctionSpec<typeof VerifyPurchaseInput, typeof VerifyPurchaseOutput> {
  return {
    name: 'verify-purchase',
    input: VerifyPurchaseInput,
    output: VerifyPurchaseOutput,
    rateLimit: { max: 20, windowSeconds: 3600 },
    async work(ctx, input) {
      if (!deps.play) throw new AppError('billing_not_configured');
      if (input.product_id !== deps.productId) {
        throw new AppError('invalid_purchase');
      }

      const sub = await deps.play.getSubscription(input.purchase_token);
      if (!sub) throw new AppError('invalid_purchase');

      const item = lineItemFor(sub, deps.productId);
      if (!item) throw new AppError('invalid_purchase');
      const basePlan = item.offerDetails?.basePlanId;
      if (basePlan && basePlan !== deps.basePlanId) {
        throw new AppError('invalid_purchase');
      }

      // Bound to this student when bought (obfuscatedAccountId = sha-256 of the user id).
      // ST-51: bought by another Fizzix account on this Google account → say so plainly.
      const accountId = await deps.sha256Hex(ctx.user.id);
      const boughtBy = sub.externalAccountIdentifiers?.obfuscatedExternalAccountId;
      if (!boughtBy) throw new AppError('invalid_purchase');
      if (boughtBy !== accountId) throw new AppError('purchase_other_account');

      const status = toStatus(sub.subscriptionState);
      if (status === 'pending') throw new AppError('purchase_pending');
      if (!status) throw new AppError('invalid_purchase');

      const expiry = item.expiryTime ? Date.parse(item.expiryTime) : NaN;
      if (!Number.isFinite(expiry)) throw new AppError('invalid_purchase');
      const periodEnd = new Date(expiry).toISOString();

      const tokenHash = await deps.sha256Hex(input.purchase_token);
      const premium = await deps.record(ctx.user.id, tokenHash, status, periodEnd);

      // Acknowledge after recording, so a failed acknowledge is retried by verifying again.
      if (
        (status === 'active' || status === 'grace') &&
        sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING'
      ) {
        await deps.play.acknowledge(deps.productId, input.purchase_token);
      }

      return {
        premium: premium && expiry > deps.now(),
        status,
        period_end: periodEnd,
      };
    },
  };
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
