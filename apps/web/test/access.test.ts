import { describe, expect, it } from 'vitest';
import { accessState } from '../src/lib/access';

const staff = { signedIn: true, role: 'reviewer', verifiedFactors: 1, currentLevel: 'aal2' };

describe('AD-08 who may open the review panel', () => {
  it('sends visitors to sign in', () => {
    expect(accessState({ ...staff, signedIn: false })).toBe('login');
  });
  it('turns away students', () => {
    expect(accessState({ ...staff, role: 'student' })).toBe('forbidden');
    expect(accessState({ ...staff, role: null })).toBe('forbidden');
  });
  it('asks staff without an authenticator to set one up', () => {
    expect(accessState({ ...staff, verifiedFactors: 0, currentLevel: 'aal1' })).toBe('mfa-setup');
  });
  it('asks for the code when the session is not two-step yet', () => {
    expect(accessState({ ...staff, currentLevel: 'aal1' })).toBe('mfa-verify');
  });
  it('lets two-step reviewers and admins in', () => {
    expect(accessState(staff)).toBe('ok');
    expect(accessState({ ...staff, role: 'admin' })).toBe('ok');
  });
});
