/**
 * ST-52 / AD-14 · POST /functions/v1/play-notifications — Google Play real-time developer
 * notifications, pushed by Cloud Pub/Sub (ADR-0032). Not called by the app.
 *
 *   verify the Pub/Sub OIDC token (Google-signed, our audience and service account)
 *   → validate the envelope → decode the notification → for our package only:
 *     subscription event → ask Google for the purchase (never trust the message itself)
 *       → find its student (token hash, the token it replaced, or the account id)
 *       → record status and paid-until → acknowledge if still pending
 *     refund / chargeback (voided) → Premium ends now
 *   → { handled }
 *
 * Renewals, grace periods, holds, cancels, expiries and refunds reach the server without the
 * app. An internal error answers 500 so Pub/Sub retries; anything not ours is acknowledged
 * and ignored. Purchase tokens are hashed; they never reach the database or the logs.
 */
import { z } from 'zod';
import { AppError, type PublicFunctionSpec } from '../_shared/handler.ts';
import { toStatus, type PlayClient, type SubscriptionStatus } from '../_shared/google-play.ts';

/** The Pub/Sub push envelope (extra fields allowed: Pub/Sub adds snake_case copies). */
export const PushEnvelope = z.object({
  message: z
    .object({
      data: z.string().min(1).max(65_536),
      messageId: z.string().max(200).optional(),
    })
    .passthrough(),
  subscription: z.string().max(500).optional(),
});

/** A Google Play developer notification (inside message.data, base64 JSON). */
export const DeveloperNotification = z
  .object({
    packageName: z.string(),
    subscriptionNotification: z
      .object({
        notificationType: z.number().int(),
        purchaseToken: z.string().min(10).max(4096),
        subscriptionId: z.string().optional(),
      })
      .optional(),
    voidedPurchaseNotification: z
      .object({
        purchaseToken: z.string().min(10).max(4096),
        productType: z.number().int().optional(),
      })
      .optional(),
    testNotification: z.object({}).passthrough().optional(),
  })
  .passthrough();

export const PlayNotificationsOutput = z
  .object({ handled: z.enum(['updated', 'voided', 'test', 'ignored']) })
  .strict();

export interface PlayNotificationsDeps {
  /** null when Play is not configured: nothing can be checked, so nothing is recorded. */
  play: PlayClient | null;
  packageName: string | null;
  productId: string;
  verifyCaller(req: Request): Promise<boolean>;
  sha256Hex(value: string): Promise<string>;
  /** The student a purchase belongs to: by its token, the token it replaced, or account id. */
  owner(
    tokenHash: string,
    linkedHash: string | null,
    accountId: string | null,
  ): Promise<string | null>;
  record(
    userId: string,
    tokenHash: string,
    status: SubscriptionStatus,
    periodEnd: string,
  ): Promise<boolean>;
  /** Refund or chargeback: Premium from this purchase ends now. */
  voidPurchase(tokenHash: string): Promise<void>;
}

function decode(data: string): unknown {
  try {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function playNotificationsSpec(
  deps: PlayNotificationsDeps,
): PublicFunctionSpec<typeof PushEnvelope, typeof PlayNotificationsOutput> {
  return {
    name: 'play-notifications',
    input: PushEnvelope,
    output: PlayNotificationsOutput,
    verifyCaller: (req) => deps.verifyCaller(req),
    async work(_ctx, envelope) {
      const parsed = DeveloperNotification.safeParse(decode(envelope.message.data));
      // Malformed: acknowledge (a retry would fail the same way) and record nothing.
      if (!parsed.success) return { handled: 'ignored' };
      const n = parsed.data;
      if (!deps.packageName || n.packageName !== deps.packageName) return { handled: 'ignored' };
      if (n.testNotification) return { handled: 'test' };

      if (n.voidedPurchaseNotification) {
        await deps.voidPurchase(await deps.sha256Hex(n.voidedPurchaseNotification.purchaseToken));
        return { handled: 'voided' };
      }

      const sn = n.subscriptionNotification;
      if (!sn) return { handled: 'ignored' };
      if (sn.subscriptionId && sn.subscriptionId !== deps.productId) return { handled: 'ignored' };
      if (!deps.play) throw new AppError('billing_not_configured');

      // The message only says "something changed": the state comes from Google itself.
      const sub = await deps.play.getSubscription(sn.purchaseToken);
      if (!sub) return { handled: 'ignored' };
      const item = sub.lineItems.find((i) => i.productId === deps.productId);
      if (!item) return { handled: 'ignored' };
      const status = toStatus(sub.subscriptionState);
      if (!status || status === 'pending') return { handled: 'ignored' };
      const expiry = item.expiryTime ? Date.parse(item.expiryTime) : NaN;
      if (!Number.isFinite(expiry)) return { handled: 'ignored' };

      const tokenHash = await deps.sha256Hex(sn.purchaseToken);
      const linkedHash = sub.linkedPurchaseToken
        ? await deps.sha256Hex(sub.linkedPurchaseToken)
        : null;
      const accountId = sub.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null;
      const userId = await deps.owner(tokenHash, linkedHash, accountId);
      // Not linked to any student yet: the app records it when it confirms the purchase.
      if (!userId) return { handled: 'ignored' };

      try {
        await deps.record(userId, tokenHash, status, new Date(expiry).toISOString());
      } catch (e) {
        if (e instanceof AppError && e.code === 'purchase_in_use') return { handled: 'ignored' };
        throw e;
      }

      // Bought but never confirmed by the app: acknowledge here so Google does not refund it.
      if (
        (status === 'active' || status === 'grace') &&
        sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING'
      ) {
        await deps.play.acknowledge(deps.productId, sn.purchaseToken);
      }
      return { handled: 'updated' };
    },
  };
}
