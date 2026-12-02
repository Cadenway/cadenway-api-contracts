import { describe, expect, it } from 'vitest';

import {
  ListAuditLogInternalQueryParams,
  ListAuditLogInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/organization-service';
import {
  ListAuditLogQueryParams,
  ListAuditLogResponse,
} from '../../packages/contracts/src/generated/validators/public/organizations';

// Pins what the gateway and the web application rely on in the audit log of an organization: the
// filters a request may send, and that a page keeps validating when organization-service records
// actions, actor types or target types that a later version adds.

/**
 * Constant ROLE_CHANGE_ENTRY
 *
 * @description
 * The entry of the mockup "Camille Martin a changé le rôle de Inès Robert, Membre → Administratrice".
 *
 * @type {Record<string, unknown>}
 */
const ROLE_CHANGE_ENTRY: Record<string, unknown> = {
  id: '019a6f20-7a1b-7c2d-8e3f-4a5b6c7d8e01',
  occurredAt: '2026-11-07T18:03:00Z',
  category: 'members',
  action: 'member.role-changed',
  actor: { type: 'user', id: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30', name: 'Camille Martin' },
  target: { type: 'member', id: '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e41', label: 'Inès Robert' },
  ipAddress: '192.0.2.14',
  details: { role: 'admin', previousRole: 'member' },
};

describe('audit log of an organization', () => {
  it('accepts the filters of the log and refuses an unknown category', () => {
    const filters: Record<string, unknown> = {
      category: ['members', 'invitations'],
      actorId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30',
      occurredFrom: '2026-11-01T00:00:00Z',
      occurredTo: '2026-11-09T00:00:00Z',
    };

    expect(ListAuditLogQueryParams.parse(filters)).toMatchObject({ ...filters, limit: 50 });
    expect(ListAuditLogInternalQueryParams.safeParse(filters).success).toBe(true);
    expect(ListAuditLogQueryParams.safeParse({ category: ['security'] }).success).toBe(false);
  });

  it('keeps a page valid when later versions record new actions and types', () => {
    const later: Record<string, unknown> = {
      ...ROLE_CHANGE_ENTRY,
      category: 'security',
      action: 'api-token.created',
      actor: { type: 'api-client', id: 'integration', name: null },
      target: { type: 'api-token', id: null, label: 'Intégration continue GitLab' },
      details: { scopes: ['tasks:read'] },
    };
    const page: Record<string, unknown> = {
      items: [ROLE_CHANGE_ENTRY, later],
      nextCursor: null,
      retentionDays: 90,
    };

    expect(ListAuditLogResponse.safeParse(page).success).toBe(true);
    expect(ListAuditLogInternalResponse.safeParse(page).success).toBe(true);
  });

  it('records a system fact without address and without target', () => {
    const quota: Record<string, unknown> = {
      ...ROLE_CHANGE_ENTRY,
      category: 'billing',
      action: 'subscription.changed',
      actor: { type: 'system', id: 'billing-service', name: null },
      target: null,
      ipAddress: null,
      details: { plan: 'team' },
    };

    expect(
      ListAuditLogResponse.safeParse({ items: [quota], nextCursor: null, retentionDays: 730 })
        .success,
    ).toBe(true);
    expect(
      ListAuditLogResponse.safeParse({
        items: [{ ...quota, ipAddress: undefined }],
        nextCursor: null,
        retentionDays: 90,
      }).success,
    ).toBe(false);
  });
  it('keeps the account of the previous owner beside its name in a transfer entry', () => {
    const transfer: Record<string, unknown> = {
      ...ROLE_CHANGE_ENTRY,
      category: 'organization',
      action: 'organization.ownership-transferred',
      actor: { type: 'user', id: '019a5f3c-9e1f-7b2a-8c3d-4e5f6a7b8c31', name: 'Inès Robert' },
      details: {
        previousOwnerUserId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30',
        previousOwnerName: null,
      },
    };
    const page: (entry: Record<string, unknown>) => Record<string, unknown> = (entry) => ({
      items: [entry],
      nextCursor: null,
      retentionDays: 90,
    });

    expect(ListAuditLogResponse.safeParse(page(transfer)).success).toBe(true);
    expect(
      ListAuditLogResponse.safeParse(
        page({ ...transfer, details: { previousOwnerUserId: 'Camille Martin' } }),
      ).success,
    ).toBe(false);
  });

  it('records a monthly quota crossing with its month and a stock one without', () => {
    const crossing: (
      metric: string,
      details: Record<string, unknown>,
    ) => Record<string, unknown> = (metric, details) => ({
      ...ROLE_CHANGE_ENTRY,
      category: 'billing',
      action: 'quota.threshold-reached',
      actor: { type: 'system', id: 'billing-service', name: null },
      target: { type: 'quota', id: metric, label: null },
      ipAddress: null,
      details: { metric, thresholdPercent: 80, ...details },
    });
    const page: Record<string, unknown> = {
      items: [
        crossing('api-calls', { periodStart: '2026-12-01T00:00:00Z' }),
        crossing('automation-runs', { periodStart: '2026-12-01T00:00:00Z' }),
        crossing('storage', {}),
      ],
      nextCursor: null,
      retentionDays: 90,
    };

    expect(ListAuditLogResponse.safeParse(page).success).toBe(true);
    expect(ListAuditLogInternalResponse.safeParse(page).success).toBe(true);
    expect(
      ListAuditLogResponse.safeParse({
        ...page,
        items: [crossing('api-calls', { periodStart: 'December 2026' })],
      }).success,
    ).toBe(false);
  });
});
