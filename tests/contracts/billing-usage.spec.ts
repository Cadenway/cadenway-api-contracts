import { describe, expect, it } from 'vitest';

import { GetBillingUsageInternalResponse } from '../../packages/contracts/src/generated/validators/internal/billing-service';
import { GetBillingUsageResponse } from '../../packages/contracts/src/generated/validators/public/billing';

/**
 * Constant atelierNordTeamUsage
 *
 * @description
 * Atelier Nord on the Team plan in December 2026, both metrics counted from the first day.
 *
 * @type {Record<string, unknown>}
 */
const atelierNordTeamUsage: Record<string, unknown> = {
  period: { start: '2026-12-01T00:00:00Z', end: '2027-01-01T00:00:00Z' },
  apiCalls: {
    used: 48210,
    allowance: { kind: 'limited', limit: 500000 },
    measuredSince: '2026-12-01T00:00:00Z',
  },
  automationRuns: {
    used: 1250,
    allowance: { kind: 'limited', limit: 10000 },
    measuredSince: '2026-12-01T00:00:00Z',
  },
};

/**
 * Function withAutomationRuns
 *
 * @description
 * Returns the Team fixture with its automation run counter replaced.
 *
 * @param {Record<string, unknown>} automationRuns - Counter to put in place.
 * @returns {Record<string, unknown>} The usage with that counter.
 */
function withAutomationRuns(automationRuns: Record<string, unknown>): Record<string, unknown> {
  return { ...atelierNordTeamUsage, automationRuns };
}

describe('Monthly billing usage', () => {
  it.each([
    ['public', GetBillingUsageResponse],
    ['internal', GetBillingUsageInternalResponse],
  ])('accepts %s counters with each allowance kind', (_side, usage) => {
    expect(usage.safeParse(atelierNordTeamUsage).success).toBe(true);
    for (const allowance of [{ kind: 'unlimited' }, { kind: 'contract' }]) {
      expect(
        usage.safeParse(
          withAutomationRuns({
            used: 0,
            allowance,
            measuredSince: '2026-12-14T09:30:00Z',
          }),
        ).success,
      ).toBe(true);
    }
  });

  it.each([
    ['public', GetBillingUsageResponse],
    ['internal', GetBillingUsageInternalResponse],
  ])('refuses %s malformed counters and allowances', (_side, usage) => {
    const counter: (overrides: Record<string, unknown>) => Record<string, unknown> = (
      overrides: Record<string, unknown>,
    ): Record<string, unknown> =>
      withAutomationRuns({
        used: 3,
        allowance: { kind: 'limited', limit: 10000 },
        measuredSince: '2026-12-01T00:00:00Z',
        ...overrides,
      });
    expect(usage.safeParse(counter({ allowance: { kind: 'limited' } })).success).toBe(false);
    expect(usage.safeParse(counter({ allowance: { kind: 'limited', limit: 0 } })).success).toBe(
      false,
    );
    expect(usage.safeParse(counter({ allowance: { kind: 'metered' } })).success).toBe(false);
    expect(usage.safeParse(counter({ allowance: null })).success).toBe(false);
    expect(usage.safeParse(counter({ used: -1 })).success).toBe(false);
    expect(usage.safeParse(counter({ measuredSince: undefined })).success).toBe(false);
    expect(
      usage.safeParse({
        period: atelierNordTeamUsage['period'],
        automationRuns: atelierNordTeamUsage['automationRuns'],
      }).success,
    ).toBe(false);
  });
});
