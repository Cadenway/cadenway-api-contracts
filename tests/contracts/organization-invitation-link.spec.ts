import { describe, expect, it } from 'vitest';

import { eventSchemas } from '../../packages/contracts/src/generated/events/organization-service';
import {
  AcceptInvitationLinkBody,
  CreateInvitationLinkBody,
  CreateInvitationLinkHeader,
  GetInvitationLinkResponse,
  InspectInvitationLinkBody,
  RegenerateInvitationLinkHeader,
} from '../../packages/contracts/src/generated/validators/public/members';
import {
  CreateInvitationLinkInternalHeader,
  RegenerateInvitationLinkInternalHeader,
} from '../../packages/contracts/src/generated/validators/internal/organization-service';

// Pins what organization-service, the gateway and the web application rely on in the reusable
// invitation link: the settings a creation accepts, the link its owners and admins read, and the
// join event that names the link without breaking the consumers of member.joined.v1.

/**
 * Constant JOINED_BY_LINK
 *
 * @description
 * Payload of `member.joined.v1` for a person who joined Atelier Nord with its invitation link.
 *
 * @type {Record<string, unknown>}
 */
const JOINED_BY_LINK: Record<string, unknown> = {
  id: '019a6f40-2c3d-7e4f-8a5b-6c7d8e9f0a40',
  occurredAt: '2026-11-09T10:30:00Z',
  organizationId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b2f',
  actor: { type: 'user', id: '019a5f3c-c4d5-7e6f-8a7b-9c0d1e2f3a45' },
  version: 1,
  memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e52',
  userId: '019a5f3c-c4d5-7e6f-8a7b-9c0d1e2f3a45',
  role: 'member',
  invitationId: null,
  invitationLinkId: '019a6f40-2c3d-7e4f-8a5b-6c7d8e9f0a31',
};

describe('invitation link of an organization', () => {
  it('creates a member link of 1, 7 or 30 days, kept to a lowercase domain or to nobody', () => {
    expect(
      CreateInvitationLinkBody.safeParse({
        role: 'member',
        validityDays: 7,
        allowedEmailDomain: 'ateliernord.fr',
      }).success,
    ).toBe(true);
    expect(CreateInvitationLinkBody.safeParse({}).success).toBe(true);
    expect(CreateInvitationLinkBody.safeParse({ allowedEmailDomain: null }).success).toBe(true);
    expect(CreateInvitationLinkBody.safeParse({ role: 'admin' }).success).toBe(false);
    expect(CreateInvitationLinkBody.safeParse({ role: 'guest' }).success).toBe(false);
    expect(CreateInvitationLinkBody.safeParse({ validityDays: 14 }).success).toBe(false);
    expect(
      CreateInvitationLinkBody.safeParse({ allowedEmailDomain: '@ateliernord.fr' }).success,
    ).toBe(false);
    expect(
      CreateInvitationLinkBody.safeParse({ allowedEmailDomain: 'AtelierNord.fr' }).success,
    ).toBe(false);
  });

  it('reads the link with its token and an extensible status', () => {
    const link: Record<string, unknown> = {
      id: '019a6f40-2c3d-7e4f-8a5b-6c7d8e9f0a31',
      token: 'ExampleOnlyInvitationLinkToken0000',
      role: 'member',
      validityDays: 7,
      allowedEmailDomain: 'ateliernord.fr',
      status: 'active',
      createdBy: { userId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30', name: 'Camille Martin' },
      createdAt: '2026-11-08T09:30:00Z',
      expiresAt: '2026-11-15T09:30:00Z',
    };

    expect(GetInvitationLinkResponse.safeParse(link).success).toBe(true);
    expect(GetInvitationLinkResponse.safeParse({ ...link, status: 'paused' }).success).toBe(true);
    expect(AcceptInvitationLinkBody.safeParse({ token: link['token'] }).success).toBe(true);
    expect(AcceptInvitationLinkBody.safeParse({}).success).toBe(false);
    // A malformed token reaches organization-service, which answers 404 rather than 400.
    expect(AcceptInvitationLinkBody.safeParse({ token: '' }).success).toBe(true);
    expect(AcceptInvitationLinkBody.safeParse({ token: 'x'.repeat(300) }).success).toBe(true);
    expect(InspectInvitationLinkBody.safeParse({ token: 'an-7Kq2fP' }).success).toBe(true);
    expect(GetInvitationLinkResponse.safeParse({ ...link, token: 'an-7Kq2fP' }).success).toBe(
      false,
    );
  });

  it('names the link in member.joined.v1 and keeps the payloads without it valid', () => {
    const schema: (typeof eventSchemas)['member.joined.v1'] = eventSchemas['member.joined.v1'];
    const withoutLink: Record<string, unknown> = { ...JOINED_BY_LINK };
    delete withoutLink['invitationLinkId'];

    expect(schema.parse(JOINED_BY_LINK)).toEqual(JOINED_BY_LINK);
    expect(schema.safeParse(withoutLink).success).toBe(true);
    expect(schema.safeParse({ ...JOINED_BY_LINK, invitationLinkId: 'an-7Kq2fP' }).success).toBe(
      false,
    );
  });
  it('requires an idempotency key on every rotation of the token', () => {
    const headers: readonly { safeParse: (value: unknown) => { success: boolean } }[] = [
      CreateInvitationLinkHeader,
      RegenerateInvitationLinkHeader,
      CreateInvitationLinkInternalHeader,
      RegenerateInvitationLinkInternalHeader,
    ];

    for (const header of headers) {
      expect(header.safeParse({}).success).toBe(false);
      expect(header.safeParse({ 'Idempotency-Key': '' }).success).toBe(false);
      expect(header.safeParse({ 'Idempotency-Key': 'clé avec espace' }).success).toBe(false);
      expect(
        header.safeParse({ 'idempotency-key': '9b2c4f1e-6a7d-4e3b-8c5f-2d1a0e9b7c64' }).success,
      ).toBe(true);
    }
  });
});
