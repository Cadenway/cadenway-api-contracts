import { describe, expect, it } from 'vitest';

import { eventSchemas } from '../../packages/contracts/src/generated/events/organization-service';
import {
  AcceptOwnershipTransferResponse,
  RequestOwnershipTransferBody,
  RequestOwnershipTransferHeader,
} from '../../packages/contracts/src/generated/validators/public/organizations';

// Pins what organization-service, the gateway, notification-service and the web application rely on
// in the transfer of ownership: what a request names, the transfer the owner and the proposed owner
// read, and the events that end it, including the role changes that move the role `owner`.

/**
 * Constant ORGANIZATION_ID
 *
 * @description
 * UUID v7 standing for Atelier Nord, the organization of the mockup data.
 *
 * @type {string}
 */
const ORGANIZATION_ID: string = '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b2f';

/**
 * Constant CAMILLE_ID
 *
 * @description
 * UUID v7 standing for the account of Camille Martin, the owner who asks.
 *
 * @type {string}
 */
const CAMILLE_ID: string = '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30';

/**
 * Constant INES_ID
 *
 * @description
 * UUID v7 standing for the account of Inès Robert, the admin proposed as owner.
 *
 * @type {string}
 */
const INES_ID: string = '019a5f3c-9e1f-7b2a-8c3d-4e5f6a7b8c31';

/**
 * Constant TRANSFER_ID
 *
 * @description
 * UUID v7 standing for the transfer of Atelier Nord from Camille Martin to Inès Robert.
 *
 * @type {string}
 */
const TRANSFER_ID: string = '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c51';

describe('transfer of ownership of an organization', () => {
  it('names one membership and takes an optional If-Match on the organization', () => {
    expect(
      RequestOwnershipTransferBody.safeParse({ memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e41' })
        .success,
    ).toBe(true);
    expect(RequestOwnershipTransferBody.safeParse({}).success).toBe(false);
    expect(RequestOwnershipTransferHeader.safeParse({ 'If-Match': '"3"' }).success).toBe(true);
  });

  it('answers the accepted transfer with an extensible status', () => {
    const accepted: Record<string, unknown> = {
      id: TRANSFER_ID,
      status: 'accepted',
      from: {
        userId: CAMILLE_ID,
        memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e40',
        name: 'Camille Martin',
      },
      to: {
        userId: INES_ID,
        memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e41',
        name: 'Inès Robert',
      },
      requestedAt: '2026-11-08T10:00:00Z',
      expiresAt: '2026-11-15T10:00:00Z',
      answeredAt: '2026-11-09T08:45:00Z',
    };

    expect(AcceptOwnershipTransferResponse.safeParse(accepted).success).toBe(true);
    expect(
      AcceptOwnershipTransferResponse.safeParse({ ...accepted, status: 'superseded' }).success,
    ).toBe(true);
  });

  it('moves the role owner with two role changes and one transfer event', () => {
    const base: Record<string, unknown> = {
      occurredAt: '2026-11-09T08:45:00Z',
      organizationId: ORGANIZATION_ID,
      actor: { type: 'user', id: INES_ID },
    };
    const newOwner: Record<string, unknown> = {
      ...base,
      id: '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c63',
      version: 3,
      memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e41',
      userId: INES_ID,
      role: 'owner',
      previousRole: 'admin',
    };
    const previousOwner: Record<string, unknown> = {
      ...base,
      id: '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c64',
      version: 2,
      memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e40',
      userId: CAMILLE_ID,
      role: 'admin',
      previousRole: 'owner',
    };
    const transferred: Record<string, unknown> = {
      ...base,
      id: '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c62',
      version: 4,
      transferId: TRANSFER_ID,
      ownerUserId: INES_ID,
      ownerMemberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e41',
      previousOwnerUserId: CAMILLE_ID,
      previousOwnerMemberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e40',
    };

    expect(eventSchemas['member.role-changed.v1'].safeParse(newOwner).success).toBe(true);
    expect(eventSchemas['member.role-changed.v1'].safeParse(previousOwner).success).toBe(true);
    expect(eventSchemas['organization.ownership-transferred.v1'].parse(transferred)).toEqual(
      transferred,
    );
  });

  it('ends a transfer at version 2 with an open reason', () => {
    const declined: Record<string, unknown> = {
      id: '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c61',
      occurredAt: '2026-11-09T08:45:00Z',
      organizationId: ORGANIZATION_ID,
      actor: { type: 'user', id: INES_ID },
      version: 2,
      transferId: TRANSFER_ID,
      recipientUserId: INES_ID,
      reason: 'declined',
    };
    const schema: (typeof eventSchemas)['organization.ownership-transfer-cancelled.v1'] =
      eventSchemas['organization.ownership-transfer-cancelled.v1'];

    expect(schema.safeParse(declined).success).toBe(true);
    expect(schema.safeParse({ ...declined, reason: 'owner-left' }).success).toBe(true);
    expect(schema.safeParse({ ...declined, version: 1 }).success).toBe(false);
  });
});
