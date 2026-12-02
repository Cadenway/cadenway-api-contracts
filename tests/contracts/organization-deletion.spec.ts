import { describe, expect, it } from 'vitest';

import { eventSchemas } from '../../packages/contracts/src/generated/events/organization-service';
import {
  GetSearchMembershipInternalResponse,
  ListDeletedOrganizationsInternalResponse,
  ScheduleOrganizationDeletionInternalHeader,
} from '../../packages/contracts/src/generated/validators/internal/organization-service';
import { GetOrganizationCountsInternalResponse } from '../../packages/contracts/src/generated/validators/internal/task-service';
import {
  GetOrganizationDeletionImpactResponse,
  ListAuditLogResponse,
  ListMyOrganizationsResponse,
  ListOwnedOrganizationDeletionsResponse,
  ScheduleOrganizationDeletionBody,
  ScheduleOrganizationDeletionHeader,
  ScheduleOrganizationDeletionResponse,
} from '../../packages/contracts/src/generated/validators/public/organizations';

// Pins what organization-service, the gateway, the services that erase tenant data and the web
// application rely on in the deletion of an organization: what a scheduling sends, the impact the
// dialog shows, the pending deletion the owner finds outside the organization, and the three events
// whose last one is a tombstone.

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
 * UUID v7 standing for the account of Camille Martin, the owner of Atelier Nord.
 *
 * @type {string}
 */
const CAMILLE_ID: string = '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30';

/**
 * Constant DELETION_ID
 *
 * @description
 * UUID v7 standing for the scheduled deletion of Atelier Nord.
 *
 * @type {string}
 */
const DELETION_ID: string = '019a7a10-2b3c-7d4e-8f5a-6b7c8d9e0f11';

/**
 * Constant SCHEDULED_EVENT
 *
 * @description
 * The `organization.deletion-scheduled.v1` of Camille Martin deleting Atelier Nord.
 *
 * @type {Record<string, unknown>}
 */
const SCHEDULED_EVENT: Record<string, unknown> = {
  id: '019a7a10-2b3c-7d4e-8f5a-6b7c8d9e0f21',
  occurredAt: '2026-12-02T10:00:00Z',
  organizationId: ORGANIZATION_ID,
  actor: { type: 'user', id: CAMILLE_ID },
  version: 5,
  deletionId: DELETION_ID,
  deletionSequence: 1,
  deleteAt: '2027-01-01T10:00:00Z',
  organization: { name: 'Atelier Nord' },
};

describe('deletion of an organization', () => {
  it('requires the typed name and an idempotency key, with an optional If-Match', () => {
    expect(
      ScheduleOrganizationDeletionBody.safeParse({ confirmationName: 'Atelier Nord' }).success,
    ).toBe(true);
    expect(ScheduleOrganizationDeletionBody.safeParse({}).success).toBe(false);
    expect(ScheduleOrganizationDeletionBody.safeParse({ confirmationName: '' }).success).toBe(
      false,
    );
    const key: string = '7c1e3a5b-2d4f-4a6c-8e0b-1f3d5a7c9e21';

    expect(
      ScheduleOrganizationDeletionHeader.safeParse({ 'Idempotency-Key': key, 'If-Match': '"5"' })
        .success,
    ).toBe(true);
    expect(ScheduleOrganizationDeletionHeader.safeParse({ 'If-Match': '"5"' }).success).toBe(false);
    expect(
      ScheduleOrganizationDeletionInternalHeader.safeParse({ 'idempotency-key': key }).success,
    ).toBe(true);
    expect(ScheduleOrganizationDeletionInternalHeader.safeParse({}).success).toBe(false);
  });

  it('answers the scheduled deletion with its id and date', () => {
    expect(
      ScheduleOrganizationDeletionResponse.safeParse({
        id: DELETION_ID,
        deleteAt: '2027-01-01T10:00:00Z',
      }).success,
    ).toBe(true);
    expect(
      ScheduleOrganizationDeletionResponse.safeParse({ deleteAt: '2027-01-01T10:00:00Z' }).success,
    ).toBe(false);
  });

  it('gives the impact of the dialog and names the parts it could not read', () => {
    const complete: Record<string, unknown> = {
      members: 16,
      guests: 2,
      spaces: 6,
      tasks: 1284,
      storageBytes: 1_240_000_000,
      partial: [],
    };

    expect(GetOrganizationDeletionImpactResponse.safeParse(complete).success).toBe(true);
    expect(
      GetOrganizationDeletionImpactResponse.safeParse({
        ...complete,
        spaces: null,
        tasks: null,
        storageBytes: null,
        partial: ['content', 'storage'],
      }).success,
    ).toBe(true);
    expect(
      GetOrganizationDeletionImpactResponse.safeParse({ ...complete, partial: ['documents'] })
        .success,
    ).toBe(true);
    expect(
      GetOrganizationDeletionImpactResponse.safeParse({ ...complete, members: null }).success,
    ).toBe(false);
    expect(
      GetOrganizationCountsInternalResponse.safeParse({ spaces: 6, tasks: 1284 }).success,
    ).toBe(true);
    expect(GetOrganizationCountsInternalResponse.safeParse({ spaces: 6 }).success).toBe(false);
  });

  it('lists the pending deletion to its owner, in the picker and outside the organization', () => {
    const entry: Record<string, unknown> = {
      id: ORGANIZATION_ID,
      name: 'Atelier Nord',
      slug: 'atelier-nord',
      role: 'owner',
      memberCount: 18,
      plan: 'free',
      joinedAt: '2026-03-02T09:00:00Z',
    };
    const deletion: Record<string, unknown> = { id: DELETION_ID, deleteAt: '2027-01-01T10:00:00Z' };

    expect(
      ListMyOrganizationsResponse.safeParse({
        items: [entry, { ...entry, deletion: null }, { ...entry, deletion }],
        nextCursor: null,
      }).success,
    ).toBe(true);
    expect(
      ListMyOrganizationsResponse.safeParse({
        items: [{ ...entry, deletion: { id: DELETION_ID } }],
        nextCursor: null,
      }).success,
    ).toBe(false);
    expect(
      ListOwnedOrganizationDeletionsResponse.safeParse({
        items: [
          {
            id: DELETION_ID,
            organizationId: ORGANIZATION_ID,
            name: 'Atelier Nord',
            slug: 'atelier-nord',
            deleteAt: '2027-01-01T10:00:00Z',
          },
        ],
        nextCursor: null,
      }).success,
    ).toBe(true);
  });

  it('exports the tombstones with what the final side effects need', () => {
    const tombstone: Record<string, unknown> = {
      organizationId: ORGANIZATION_ID,
      deletedAt: '2027-01-01T10:00:05Z',
      ownerUserId: CAMILLE_ID,
      organization: { name: 'Atelier Nord' },
    };

    expect(
      ListDeletedOrganizationsInternalResponse.safeParse({ items: [tombstone], nextCursor: null })
        .success,
    ).toBe(true);
    expect(
      ListDeletedOrganizationsInternalResponse.safeParse({
        items: [{ organizationId: ORGANIZATION_ID, deletedAt: '2027-01-01T10:00:05Z' }],
        nextCursor: null,
      }).success,
    ).toBe(false);
    expect(
      ListDeletedOrganizationsInternalResponse.safeParse({
        items: [{ ...tombstone, organization: {} }],
        nextCursor: null,
      }).success,
    ).toBe(false);
  });

  it('proves a membership with the API token generation of the organization', () => {
    const proof: Record<string, unknown> = {
      memberId: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e40',
      role: 'owner',
      version: 2,
    };

    expect(GetSearchMembershipInternalResponse.safeParse(proof).success).toBe(true);
    expect(
      GetSearchMembershipInternalResponse.safeParse({ ...proof, apiTokenGeneration: 0 }).success,
    ).toBe(true);
    expect(
      GetSearchMembershipInternalResponse.safeParse({ ...proof, apiTokenGeneration: 3 }).success,
    ).toBe(true);
    expect(
      GetSearchMembershipInternalResponse.safeParse({ ...proof, apiTokenGeneration: -1 }).success,
    ).toBe(false);
    expect(
      GetSearchMembershipInternalResponse.safeParse({ ...proof, apiTokenGeneration: 1.5 }).success,
    ).toBe(false);
    expect(
      GetSearchMembershipInternalResponse.safeParse({ ...proof, apiTokenGeneration: null }).success,
    ).toBe(false);
  });

  it('records the scheduling and the cancellation in the audit log', () => {
    const scheduled: Record<string, unknown> = {
      id: '019a7a10-2b3c-7d4e-8f5a-6b7c8d9e0f31',
      occurredAt: '2026-12-02T10:00:00Z',
      category: 'organization',
      action: 'organization.deletion-scheduled',
      actor: { type: 'user', id: CAMILLE_ID, name: 'Camille Martin' },
      target: { type: 'organization', id: ORGANIZATION_ID, label: 'Atelier Nord' },
      ipAddress: '192.0.2.14',
      details: { deleteAt: '2027-01-01T10:00:00Z' },
    };

    expect(
      ListAuditLogResponse.safeParse({
        items: [
          scheduled,
          { ...scheduled, action: 'organization.deletion-cancelled', details: {} },
        ],
        nextCursor: null,
        retentionDays: 90,
      }).success,
    ).toBe(true);
  });

  it('orders the deletion transitions by an organization-wide deletion sequence', () => {
    const scheduledSchema: (typeof eventSchemas)['organization.deletion-scheduled.v1'] =
      eventSchemas['organization.deletion-scheduled.v1'];
    const cancelledSchema: (typeof eventSchemas)['organization.deletion-cancelled.v1'] =
      eventSchemas['organization.deletion-cancelled.v1'];

    expect(scheduledSchema.parse(SCHEDULED_EVENT)).toEqual(SCHEDULED_EVENT);
    expect(scheduledSchema.safeParse({ ...SCHEDULED_EVENT, deleteAt: undefined }).success).toBe(
      false,
    );
    expect(scheduledSchema.safeParse({ ...SCHEDULED_EVENT, version: 1 }).success).toBe(false);
    expect(
      scheduledSchema.safeParse({ ...SCHEDULED_EVENT, deletionSequence: undefined }).success,
    ).toBe(false);
    expect(scheduledSchema.safeParse({ ...SCHEDULED_EVENT, deletionSequence: 0 }).success).toBe(
      false,
    );

    const cancelled: Record<string, unknown> = {
      id: '019a7a10-2b3c-7d4e-8f5a-6b7c8d9e0f22',
      occurredAt: '2026-12-05T08:30:00Z',
      organizationId: ORGANIZATION_ID,
      actor: { type: 'user', id: CAMILLE_ID },
      version: 6,
      deletionId: DELETION_ID,
      deletionSequence: 2,
    };

    expect(cancelledSchema.parse(cancelled)).toEqual(cancelled);
    expect(cancelledSchema.safeParse({ ...cancelled, deletionId: undefined }).success).toBe(false);
    expect(cancelledSchema.safeParse({ ...cancelled, deletionSequence: 1 }).success).toBe(false);
  });

  it('carries the owner and the name in the final, system-made deletion', () => {
    const deletedSchema: (typeof eventSchemas)['organization.deleted.v1'] =
      eventSchemas['organization.deleted.v1'];
    const deleted: Record<string, unknown> = {
      id: '019b7a10-2b3c-7d4e-8f5a-6b7c8d9e0f23',
      occurredAt: '2027-01-01T10:00:05Z',
      organizationId: ORGANIZATION_ID,
      actor: { type: 'system', id: 'organization-service' },
      version: 6,
      deletionId: DELETION_ID,
      deletionSequence: 2,
      ownerUserId: CAMILLE_ID,
      organization: { name: 'Atelier Nord' },
    };

    expect(deletedSchema.parse(deleted)).toEqual(deleted);
    expect(deletedSchema.safeParse({ ...deleted, version: 2 }).success).toBe(false);
    expect(deletedSchema.safeParse({ ...deleted, ownerUserId: undefined }).success).toBe(false);
    expect(deletedSchema.safeParse({ ...deleted, organization: {} }).success).toBe(false);
    expect(deletedSchema.safeParse({ ...deleted, deletionSequence: undefined }).success).toBe(
      false,
    );
  });

  it('cancels a pending transfer of ownership with an extensible reason', () => {
    const schema: (typeof eventSchemas)['organization.ownership-transfer-cancelled.v1'] =
      eventSchemas['organization.ownership-transfer-cancelled.v1'];

    expect(
      schema.safeParse({
        id: '019a7a10-2b3c-7d4e-8f5a-6b7c8d9e0f24',
        occurredAt: '2026-12-02T10:00:00Z',
        organizationId: ORGANIZATION_ID,
        actor: { type: 'user', id: CAMILLE_ID },
        version: 2,
        transferId: '019a6f60-4e5f-7a6b-8c7d-9e0f1a2b3c51',
        recipientUserId: '019a5f3c-9e1f-7b2a-8c3d-4e5f6a7b8c31',
        reason: 'organization-deletion-scheduled',
      }).success,
    ).toBe(true);
  });
});
