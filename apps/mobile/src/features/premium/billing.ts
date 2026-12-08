import { Linking } from 'react-native';
import Constants from 'expo-constants';
import {
  deepLinkToSubscriptions,
  endConnection,
  fetchProducts,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'expo-iap';

/**
 * ST-44 · the only file that talks to Google Play Billing (expo-iap). The app never decides
 * Premium from what Play says on the phone: every purchase token goes to the server
 * (verify-purchase), which asks Google and records it (ADR-0029).
 */

export interface Offer {
  productId: string;
  basePlanId: string;
  offerToken: string;
}

export type StorePurchase = {
  productId: string;
  purchaseToken: string;
  state: 'purchased' | 'pending' | 'unknown';
};

export type StoreError =
  'cancelled' | 'pending' | 'unavailable' | 'already_owned' | 'busy' | 'network' | 'store';

/** Connects to Google Play. false when billing is not available on this phone. */
export async function connectBilling(): Promise<boolean> {
  try {
    return (await initConnection()) !== false;
  } catch {
    return false;
  }
}

export async function disconnectBilling(): Promise<void> {
  try {
    await endConnection();
  } catch {
    // Already closed.
  }
}

/** The monthly base plan's offer, or null when Play does not list the product. */
export async function loadOffer(productId: string, basePlanId: string): Promise<Offer | null> {
  try {
    const products = (await fetchProducts({ skus: [productId], type: 'subs' })) ?? [];
    for (const product of products) {
      if (product.id !== productId || !('subscriptionOffers' in product)) continue;
      const offers = product.subscriptionOffers ?? [];
      // The base plan itself (no free trial or discount offer): offers without an id.
      const base =
        offers.find(
          (o) => o.basePlanIdAndroid === basePlanId && o.offerTokenAndroid && !o.id?.includes(':'),
        ) ?? offers.find((o) => o.basePlanIdAndroid === basePlanId && o.offerTokenAndroid);
      if (base?.offerTokenAndroid) {
        return { productId, basePlanId, offerToken: base.offerTokenAndroid };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Opens Google Play's purchase sheet. The result arrives through onPurchase / onPurchaseError. */
export async function startPurchase(offer: Offer, accountId: string): Promise<void> {
  await requestPurchase({
    type: 'subs',
    request: {
      google: {
        skus: [offer.productId],
        subscriptionOffers: [{ sku: offer.productId, offerToken: offer.offerToken }],
        obfuscatedAccountId: accountId,
      },
    },
  });
}

function toStorePurchase(p: Purchase): StorePurchase | null {
  if (!p.purchaseToken) return null;
  const state =
    p.purchaseState === 'purchased' || p.purchaseState === 'pending' ? p.purchaseState : 'unknown';
  return { productId: p.productId, purchaseToken: p.purchaseToken, state };
}

export function toStoreError(error: { code?: unknown }): StoreError {
  switch (String(error.code)) {
    case 'user-cancelled':
      return 'cancelled';
    case 'pending':
    case 'deferred-payment':
      return 'pending';
    case 'already-owned':
      return 'already_owned';
    case 'purchase-in-progress':
      return 'busy';
    case 'network-error':
    case 'service-timeout':
    case 'service-disconnected':
      return 'network';
    case 'billing-unavailable':
    case 'iap-not-available':
    case 'feature-not-supported':
    case 'service-error':
      return 'unavailable';
    default:
      return 'store';
  }
}

export function onPurchase(listener: (purchase: StorePurchase) => void): () => void {
  const sub = purchaseUpdatedListener((p) => {
    const purchase = toStorePurchase(p);
    if (purchase) listener(purchase);
  });
  return () => sub.remove();
}

export function onPurchaseError(listener: (error: StoreError) => void): () => void {
  const sub = purchaseErrorListener((e) => listener(toStoreError(e)));
  return () => sub.remove();
}

/** Purchases Play still holds for this product, e.g. bought before the app closed. */
export async function heldPurchases(productId: string): Promise<StorePurchase[]> {
  try {
    const all = (await getAvailablePurchases()) ?? [];
    return all
      .map(toStorePurchase)
      .filter((p): p is StorePurchase => p !== null && p.productId === productId);
  } catch {
    return [];
  }
}

/** This build's package (staging builds have their own). */
function packageName(): string | undefined {
  return Constants.expoConfig?.android?.package ?? undefined;
}

/**
 * ST-46 · opens Google Play's page for this subscription, where the student cancels or fixes
 * payment. Cancelling happens only in Google Play (Play's policy); the app never cancels.
 */
export async function openPlaySubscriptions(productId: string | null): Promise<boolean> {
  const pkg = packageName();
  try {
    await deepLinkToSubscriptions({ skuAndroid: productId, packageNameAndroid: pkg ?? null });
    return true;
  } catch {
    const query =
      pkg && productId
        ? `?sku=${encodeURIComponent(productId)}&package=${encodeURIComponent(pkg)}`
        : '';
    try {
      await Linking.openURL(`https://play.google.com/store/account/subscriptions${query}`);
      return true;
    } catch {
      return false;
    }
  }
}
