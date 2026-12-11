import { describe, expect, it } from 'vitest';

import {
  IssueDesktopHandoffInternalBody,
  RedeemDesktopHandoffInternalBody,
} from '../../packages/contracts/src/generated/validators/internal/identity-service';
import {
  IssueDesktopHandoffBody,
  RedeemDesktopHandoffBody,
} from '../../packages/contracts/src/generated/validators/public/auth';

/**
 * Constant challenge
 *
 * @description
 * An `S256` challenge of a 32-byte digest, as the desktop application sends it.
 *
 * @type {{ codeChallenge: string; codeChallengeMethod: 'S256' }}
 */
const challenge: { codeChallenge: string; codeChallengeMethod: 'S256' } = {
  codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  codeChallengeMethod: 'S256',
};

/**
 * Constant redemption
 *
 * @description
 * A handoff code and an RFC 7636 verifier of the length the desktop application generates.
 *
 * @type {{ code: string; codeVerifier: string }}
 */
const redemption: { code: string; codeVerifier: string } = {
  code: 'SwVximMcG-9I-jL_Bp0SpclsavykF_LwkQg0YIAfiKw',
  codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
};

/**
 * Constant client
 *
 * @description
 * The client the gateway saw, with the `CadenwayDesktop` product token of the desktop window.
 *
 * @type {{ ipAddress: string; userAgent: string }}
 */
const client: { ipAddress: string; userAgent: string } = {
  ipAddress: '86.247.12.30',
  userAgent: 'Mozilla/5.0 CadenwayDesktop/1.0.0',
};

describe('desktop handoff request validators', () => {
  it('accepts only an S256 challenge of a 32-byte digest on the issue', () => {
    expect(IssueDesktopHandoffBody.safeParse(challenge).success).toBe(true);
    expect(IssueDesktopHandoffInternalBody.safeParse(challenge).success).toBe(true);
    expect(
      IssueDesktopHandoffBody.safeParse({ ...challenge, codeChallengeMethod: 'plain' }).success,
    ).toBe(false);
    expect(
      IssueDesktopHandoffBody.safeParse({ ...challenge, codeChallenge: 'too-short' }).success,
    ).toBe(false);
    expect(
      IssueDesktopHandoffBody.safeParse({
        ...challenge,
        codeChallenge: `${challenge.codeChallenge}=`,
      }).success,
    ).toBe(false);
    expect(IssueDesktopHandoffBody.safeParse({ ...challenge, state: 'unused' }).success).toBe(
      false,
    );
  });

  it('refuses a challenge or a code that is not the canonical encoding of 32 bytes', () => {
    const challengeTail: string = challenge.codeChallenge.slice(0, -1);
    const codeTail: string = redemption.code.slice(0, -1);

    expect(
      IssueDesktopHandoffBody.safeParse({ ...challenge, codeChallenge: `${challengeTail}N` })
        .success,
    ).toBe(false);
    expect(
      IssueDesktopHandoffInternalBody.safeParse({
        ...challenge,
        codeChallenge: `${challengeTail}N`,
      }).success,
    ).toBe(false);
    expect(
      RedeemDesktopHandoffBody.safeParse({ ...redemption, code: `${codeTail}x` }).success,
    ).toBe(false);
    expect(
      RedeemDesktopHandoffInternalBody.safeParse({ ...redemption, client, code: `${codeTail}x` })
        .success,
    ).toBe(false);
  });

  it('accepts the code and an RFC 7636 verifier on the public redemption, and nothing else', () => {
    expect(RedeemDesktopHandoffBody.safeParse(redemption).success).toBe(true);
    expect(
      RedeemDesktopHandoffBody.safeParse({ ...redemption, codeVerifier: 'short' }).success,
    ).toBe(false);
    expect(
      RedeemDesktopHandoffBody.safeParse({ ...redemption, codeVerifier: 'a'.repeat(129) }).success,
    ).toBe(false);
    expect(
      RedeemDesktopHandoffBody.safeParse({ ...redemption, codeVerifier: `${'a'.repeat(42)}+` })
        .success,
    ).toBe(false);
    expect(RedeemDesktopHandoffBody.safeParse({ ...redemption, client }).success).toBe(false);
  });

  it('requires the client the gateway saw on the internal redemption', () => {
    expect(RedeemDesktopHandoffInternalBody.safeParse({ ...redemption, client }).success).toBe(
      true,
    );
    expect(RedeemDesktopHandoffInternalBody.safeParse(redemption).success).toBe(false);
    expect(
      RedeemDesktopHandoffInternalBody.safeParse({ ...redemption, client, rememberMe: true })
        .success,
    ).toBe(false);
  });
});
