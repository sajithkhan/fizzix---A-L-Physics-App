/**
 * ST-44 · a controllable stand-in for expo-iap (Google Play Billing has no native module in
 * Jest). Tests set what Play does: available or not, the products it lists, purchases it
 * still holds, and what happens after Subscribe (`next`).
 */
type Listener<T> = (value: T) => void;

export type NextResult =
  'purchased' | 'pending' | 'cancelled' | 'error' | 'network' | 'busy' | 'already_owned' | 'none';

export const iap = {
  available: true,
  products: [] as unknown[],
  held: [] as unknown[],
  next: 'purchased' as NextResult,
  requests: [] as unknown[],
  purchaseListeners: new Set<Listener<unknown>>(),
  errorListeners: new Set<Listener<unknown>>(),
  connections: 0,
};

export const PURCHASE_TOKEN = 'play.purchase-token_123';

export function defaultProducts() {
  return [
    {
      id: 'premium',
      type: 'subs',
      platform: 'android',
      displayPrice: 'LKR 1,999.00',
      subscriptionOffers: [
        {
          id: 'monthly',
          basePlanIdAndroid: 'monthly',
          offerTokenAndroid: 'offer-token-monthly',
          displayPrice: 'LKR 1,999.00',
          price: 1999,
        },
      ],
    },
  ];
}

export function resetIap() {
  iap.available = true;
  iap.products = defaultProducts();
  iap.held = [];
  iap.next = 'purchased';
  iap.requests = [];
  iap.purchaseListeners.clear();
  iap.errorListeners.clear();
  iap.connections = 0;
}
resetIap();

export function purchase(state: 'purchased' | 'pending' = 'purchased', token = PURCHASE_TOKEN) {
  return { productId: 'premium', purchaseToken: token, purchaseState: state, platform: 'android' };
}

function emit<T>(listeners: Set<Listener<T>>, value: T) {
  setTimeout(() => listeners.forEach((l) => l(value)), 0);
}

export const initConnection = jest.fn(async () => {
  iap.connections += 1;
  if (!iap.available) throw new Error('billing-unavailable');
  return true;
});
export const endConnection = jest.fn(async () => true);
export const fetchProducts = jest.fn(async () => iap.products);
export const getAvailablePurchases = jest.fn(async () => iap.held);
export const requestPurchase = jest.fn(async (args: unknown) => {
  iap.requests.push(args);
  switch (iap.next) {
    case 'purchased':
    case 'pending':
      emit(iap.purchaseListeners, purchase(iap.next));
      break;
    case 'cancelled':
      emit(iap.errorListeners, { code: 'user-cancelled', message: 'cancelled' });
      break;
    case 'error':
      // e.g. the card or mobile balance was declined in Google Play's sheet.
      emit(iap.errorListeners, { code: 'purchase-error', message: 'declined' });
      break;
    case 'network':
      emit(iap.errorListeners, { code: 'network-error', message: 'offline' });
      break;
    case 'busy':
      emit(iap.errorListeners, { code: 'purchase-in-progress', message: 'busy' });
      break;
    case 'already_owned':
      emit(iap.errorListeners, { code: 'already-owned', message: 'owned' });
      break;
    case 'none':
      break;
  }
  return null;
});
export const purchaseUpdatedListener = jest.fn((l: Listener<unknown>) => {
  iap.purchaseListeners.add(l);
  return { remove: () => iap.purchaseListeners.delete(l) };
});
export const purchaseErrorListener = jest.fn((l: Listener<unknown>) => {
  iap.errorListeners.add(l);
  return { remove: () => iap.errorListeners.delete(l) };
});
export const deepLinkToSubscriptions = jest.fn(async () => undefined);
