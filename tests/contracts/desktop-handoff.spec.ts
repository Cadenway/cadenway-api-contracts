import { describe, expect, it } from 'vitest';

import {
  IssueDesktopHandoffInternalBody,
  ReauthenticateInternalBody,
  RedeemDesktopHandoffInternalBody,
  RedeemDesktopHandoffInternalResponse,
  StartSsoReauthenticationInternalBody,
} from '../../packages/contracts/src/generated/validators/internal/identity-service';
import {
  IssueDesktopHandoffBody,
  ReauthenticateBody,
  RedeemDesktopHandoffBody,
  StartSsoReauthenticationBody,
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

describe('desktop handoff approval', () => {
  it('carries the approved challenge on the confirmation of identity', () => {
    expect(
      ReauthenticateBody.safeParse({ code: '261845', desktopHandoff: challenge }).success,
    ).toBe(true);
    expect(
      ReauthenticateInternalBody.safeParse({ password: 'atelier', desktopHandoff: challenge })
        .success,
    ).toBe(true);
    expect(
      ReauthenticateBody.safeParse({
        code: '261845',
        desktopHandoff: { ...challenge, codeChallengeMethod: 'plain' },
      }).success,
    ).toBe(false);
  });

  it('carries the approved challenge on the start of a company SSO confirmation', () => {
    expect(StartSsoReauthenticationBody.safeParse({ desktopHandoff: challenge }).success).toBe(
      true,
    );
    expect(
      StartSsoReauthenticationInternalBody.safeParse({
        attemptSequence: 3,
        desktopHandoff: challenge,
      }).success,
    ).toBe(true);
    expect(
      StartSsoReauthenticationBody.safeParse({
        desktopHandoff: { ...challenge, codeChallenge: 'too-short' },
      }).success,
    ).toBe(false);
  });
});

describe('desktop handoff redemption answer', () => {
  /**
   * Function answer
   *
   * @description
   * Builds the internal answer of a redemption with the given persistence of its session.
   *
   * @param {boolean} persistent - Whether the session outlives the window.
   * @returns {unknown} The answer identity-service sends to the gateway.
   */
  function answer(persistent: boolean): unknown {
    return {
      token: 'example-session-token',
      session: {
        id: '019a6a2e-4b1c-7d3e-8f5a-2c9b7e1d4a61',
        expiresAt: '2026-12-08T13:07:00Z',
        persistent,
      },
      user: {
        id: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30',
        name: 'Camille Martin',
        email: 'camille.martin@ateliernord.fr',
        language: 'fr',
        displayName: null,
        jobTitle: null,
        timeZone: 'Europe/Paris',
        version: 2,
      },
    };
  }

  it('accepts only a persistent session', () => {
    expect(RedeemDesktopHandoffInternalResponse.safeParse(answer(true)).success).toBe(true);
    expect(RedeemDesktopHandoffInternalResponse.safeParse(answer(false)).success).toBe(false);
  });
});
