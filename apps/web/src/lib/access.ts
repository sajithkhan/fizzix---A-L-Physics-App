/** Where a visitor to /admin belongs, from their session, role and two-factor state. */
export type AccessState = 'login' | 'forbidden' | 'mfa-setup' | 'mfa-verify' | 'ok';

export type AccessInput = {
  signedIn: boolean;
  role: string | null;
  /** Verified authenticator-app factors on the account. */
  verifiedFactors: number;
  /** The session's current assurance level ('aal1' or 'aal2'). */
  currentLevel: string | null;
};

export const STAFF_ROLES = ['reviewer', 'admin'] as const;

export function accessState(input: AccessInput): AccessState {
  if (!input.signedIn) return 'login';
  if (!input.role || !(STAFF_ROLES as readonly string[]).includes(input.role)) return 'forbidden';
  if (input.verifiedFactors === 0) return 'mfa-setup';
  if (input.currentLevel !== 'aal2') return 'mfa-verify';
  return 'ok';
}

export const ACCESS_PATHS: Record<Exclude<AccessState, 'ok'>, string> = {
  login: '/admin/login',
  forbidden: '/admin/forbidden',
  'mfa-setup': '/admin/mfa/setup',
  'mfa-verify': '/admin/mfa',
};
