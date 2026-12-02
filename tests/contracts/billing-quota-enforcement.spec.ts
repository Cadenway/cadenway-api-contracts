import { describe, expect, it } from 'vitest';

import {
  quotaThresholdReachedV1Schema,
  quotaThresholdReachedV2Schema,
} from '../../packages/contracts/src/generated/events/billing-service';
import { GetBillingQuotaStatusInternalResponse } from '../../packages/contracts/src/generated/validators/internal/billing-service';

/**
 * Constant decemberPeriod
 *
 * @description
 * The UTC calendar month of December 2026 that the monthly counters measure.
 *
 * @type {Record<string, string>}
 */
const decemberPeriod: Record<string, string> = {
  start: '2026-12-01T00:00:00Z',
  end: '2027-01-01T00:00:00Z',
};

/**
 * Constant apiCallsCrossing
 *
 * @description
 * Atelier Nord reaches 80% of its 500,000 Team API calls of December 2026.
 *
 * @type {Record<string, unknown>}
 */
const apiCallsCrossing: Record<string, unknown> = {
  id: '019a7005-6f7a-7b8c-9d0e-1f2a3b4c5d81',
  occurredAt: '2026-12-22T08:15:00Z',
  organizationId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b2f',
  actor: { type: 'system', id: 'billing-service' },
  version: 1,
  metric: 'api-calls',
  thresholdPercent: 80,
  used: 400120,
  limit: 500000,
  periodStart: '2026-12-01T00:00:00Z',
};

/**
 * Function withoutPeriodStart
 *
 * @description
 * Returns the API call crossing without its `periodStart` member, the shape of v1.
 *
 * @returns {Record<string, unknown>} A copy of the crossing without `periodStart`.
 */
function withoutPeriodStart(): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...apiCallsCrossing };
  delete payload['periodStart'];
  return payload;
}

describe('Monthly allowance status', () => {
  it('accepts a status within the allowances and one with used-up API calls', () => {
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse({
        period: decemberPeriod,
        apiCalls: { exceeded: false },
        automationRuns: { exceeded: false },
      }).success,
    ).toBe(true);
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse({
        period: decemberPeriod,
        apiCalls: { exceeded: true, retryAfterSeconds: 280800 },
        automationRuns: { exceeded: true },
      }).success,
    ).toBe(true);
  });

  it('refuses a status without a metric, a period or a valid retry delay', () => {
    const status: (apiCalls: Record<string, unknown>) => Record<string, unknown> = (
      apiCalls: Record<string, unknown>,
    ): Record<string, unknown> => ({
      period: decemberPeriod,
      apiCalls,
      automationRuns: { exceeded: false },
    });
    expect(GetBillingQuotaStatusInternalResponse.safeParse(status({})).success).toBe(false);
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse(
        status({ exceeded: true, retryAfterSeconds: 0 }),
      ).success,
    ).toBe(false);
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse(status({ exceeded: 'yes' })).success,
    ).toBe(false);
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse({
        period: decemberPeriod,
        apiCalls: { exceeded: false },
      }).success,
    ).toBe(false);
    expect(
      GetBillingQuotaStatusInternalResponse.safeParse({
        apiCalls: { exceeded: false },
        automationRuns: { exceeded: false },
      }).success,
    ).toBe(false);
  });
});

describe('quota.threshold-reached.v2', () => {
  it('carries the monthly metrics with their period and the stock metrics without one', () => {
    expect(quotaThresholdReachedV2Schema.safeParse(apiCallsCrossing).success).toBe(true);
    expect(
      quotaThresholdReachedV2Schema.safeParse({
        ...apiCallsCrossing,
        metric: 'automation-runs',
        used: 8000,
        limit: 10000,
      }).success,
    ).toBe(true);
    expect(
      quotaThresholdReachedV2Schema.safeParse({
        ...apiCallsCrossing,
        metric: 'storage',
        used: 4000000000,
        limit: 5000000000,
        periodStart: null,
      }).success,
    ).toBe(true);
  });

  it('lets consumers receive a metric they do not know yet', () => {
    expect(
      quotaThresholdReachedV2Schema.safeParse({ ...apiCallsCrossing, metric: 'documents' }).success,
    ).toBe(true);
  });

  it('refuses a missing period, a threshold outside 1..100 or an unknown member', () => {
    expect(quotaThresholdReachedV2Schema.safeParse(withoutPeriodStart()).success).toBe(false);
    expect(
      quotaThresholdReachedV2Schema.safeParse({ ...apiCallsCrossing, thresholdPercent: 0 }).success,
    ).toBe(false);
    expect(
      quotaThresholdReachedV2Schema.safeParse({ ...apiCallsCrossing, thresholdPercent: 101 })
        .success,
    ).toBe(false);
    expect(
      quotaThresholdReachedV2Schema.safeParse({ ...apiCallsCrossing, periodEnd: null }).success,
    ).toBe(false);
  });

  it('keeps v1 closed to the monthly metrics', () => {
    const v1Shape: Record<string, unknown> = withoutPeriodStart();
    expect(quotaThresholdReachedV1Schema.safeParse(v1Shape).success).toBe(false);
    expect(
      quotaThresholdReachedV1Schema.safeParse({
        ...v1Shape,
        metric: 'seats',
        used: 8,
        limit: 10,
      }).success,
    ).toBe(true);
  });
});
