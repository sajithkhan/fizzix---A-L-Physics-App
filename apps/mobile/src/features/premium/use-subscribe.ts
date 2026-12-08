import { useCallback, useEffect, useRef, useState } from 'react';
import { analytics } from '@/lib/analytics';
import {
  connectBilling,
  disconnectBilling,
  heldPurchases,
  loadOffer,
  onPurchase,
  onPurchaseError,
  startPurchase,
  type Offer,
  type StorePurchase,
} from './billing';
import { loadPurchaseContext, verifyPurchase, type VerifyError } from './subscribe';
import type { PurchaseContext } from '@fizzix/shared';

/** What the Premium screen can say (premium.buy.errors.*). Every one keeps the free plan. */
export type BuyError = VerifyError | 'store' | 'store_network' | 'store_busy';

export type BuyState =
  | { status: 'checking' }
  | { status: 'unavailable' }
  | { status: 'ready' }
  | { status: 'buying' }
  | { status: 'confirming' }
  | { status: 'pending' }
  | { status: 'done' }
  | { status: 'error'; error: BuyError; retryToken?: string };

/**
 * ST-44 · Subscribe with Google Play, then let the server confirm it (ADR-0029).
 *
 *   connect to Play → find the monthly offer → (any purchase Play still holds? confirm it)
 *   → Subscribe opens Play's sheet → purchase → verify-purchase on the server → Premium
 *
 * Premium is never opened from the phone's word: only after verify-purchase says so,
 * `onPremium` reloads the plan from the server.
 */
export function useSubscribe(opts: { enabled: boolean; onPremium(): void }) {
  const [state, setState] = useState<BuyState>({ status: 'checking' });
  const [attempt, setAttempt] = useState(0);
  const context = useRef<PurchaseContext | null>(null);
  const offer = useRef<Offer | null>(null);
  const confirmingToken = useRef<string | null>(null);
  const onPremium = useRef(opts.onPremium);
  onPremium.current = opts.onPremium;

  const confirm = useCallback(async (purchase: StorePurchase) => {
    const ctx = context.current;
    if (!ctx || purchase.productId !== ctx.product_id) return;
    if (purchase.state === 'pending') {
      setState({ status: 'pending' });
      return;
    }
    // One confirmation at a time per token (the listener and the held-purchase check may both fire).
    if (confirmingToken.current === purchase.purchaseToken) return;
    confirmingToken.current = purchase.purchaseToken;
    setState({ status: 'confirming' });
    const result = await verifyPurchase(purchase.purchaseToken, ctx.product_id);
    confirmingToken.current = null;
    if (result.ok && result.premium) {
      analytics.track('premium_purchased', {});
      setState({ status: 'done' });
      onPremium.current();
    } else if (!result.ok && result.error === 'purchase_pending') {
      setState({ status: 'pending' });
    } else {
      const error = result.ok ? 'invalid_purchase' : result.error;
      analytics.track('purchase_failed', { code: error });
      setState({ status: 'error', error, retryToken: purchase.purchaseToken });
    }
  }, []);

  useEffect(() => {
    if (!opts.enabled) return;
    let alive = true;
    const offPurchase = onPurchase((p) => void confirm(p));
    const offError = onPurchaseError((e) => {
      if (!alive) return;
      if (e === 'cancelled') setState({ status: 'ready' });
      else if (e === 'pending') setState({ status: 'pending' });
      else if (e === 'unavailable') setState({ status: 'unavailable' });
      else if (e === 'already_owned') {
        // Bought already (e.g. on another try): confirm that purchase instead of a new one.
        const ctx = context.current;
        if (!ctx) return;
        void heldPurchases(ctx.product_id).then((held) => {
          const owned = held.find((p) => p.state === 'purchased') ?? held[0];
          if (owned) void confirm(owned);
          else setState({ status: 'error', error: 'store' });
        });
      } else {
        const error: BuyError =
          e === 'network' ? 'store_network' : e === 'busy' ? 'store_busy' : 'store';
        analytics.track('purchase_failed', { code: error });
        setState({ status: 'error', error });
      }
    });

    void (async () => {
      const ctx = await loadPurchaseContext();
      if (!alive) return;
      if (!ctx.ok) {
        setState({ status: 'error', error: ctx.error });
        return;
      }
      context.current = ctx.context;
      if (!(await connectBilling()) || !alive) {
        if (alive) setState({ status: 'unavailable' });
        return;
      }
      offer.current = await loadOffer(ctx.context.product_id, ctx.context.base_plan_id);
      if (!alive) return;
      if (!offer.current) {
        setState({ status: 'unavailable' });
        return;
      }
      // Bought earlier but not confirmed (app closed, no internet): confirm it now.
      const held = await heldPurchases(ctx.context.product_id);
      if (!alive) return;
      const waiting = held.find((p) => p.state === 'purchased') ?? held[0];
      if (waiting && !ctx.context.premium) await confirm(waiting);
      else setState({ status: 'ready' });
    })();

    return () => {
      alive = false;
      offPurchase();
      offError();
      void disconnectBilling();
    };
  }, [opts.enabled, confirm, attempt]);

  const subscribe = useCallback(async () => {
    const ctx = context.current;
    if (!ctx || !offer.current) return;
    analytics.track('subscribe_started', {});
    setState({ status: 'buying' });
    try {
      await startPurchase(offer.current, ctx.account_id);
    } catch {
      setState({ status: 'error', error: 'store' });
    }
  }, []);

  const retry = useCallback(() => {
    if (state.status !== 'error') return;
    const ctx = context.current;
    if (state.retryToken && ctx) {
      void confirm({
        productId: ctx.product_id,
        purchaseToken: state.retryToken,
        state: 'purchased',
      });
    } else if (offer.current) {
      setState({ status: 'ready' });
    } else {
      setState({ status: 'checking' });
      setAttempt((n) => n + 1);
    }
  }, [state, confirm]);

  return { state, subscribe, retry };
}
