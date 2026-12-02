import { describe, expect, it } from 'vitest';

import {
  GetBillingSubscriptionDetailsInternalResponse,
  GetBillingSubscriptionInternalResponse,
  ListBillingPlansInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/billing-service';
import {
  GetBillingSubscriptionDetailsResponse,
  GetBillingSubscriptionResponse,
  ListBillingPlansResponse,
  CancelBillingPlanChangeHeader,
  CancelBillingSeatChangeHeader,
  OpenBillingPortalBody,
  ScheduleBillingPlanChangeBody,
  ScheduleBillingPlanChangeResponse,
  StartBillingCheckoutBody,
  SubmitBillingSalesRequestBody,
  UpdateBillingSeatsBody,
  UpdateBillingSeatsHeader,
  UpdateBillingSeatsResponse,
} from '../../packages/contracts/src/generated/validators/public/billing';

/**
 * Constant atelierNordTeamPrice
 *
 * @description
 * The annual Team price per seat of the Organisation › Facturation fixture.
 *
 * @type {Record<string, unknown>}
 */
const atelierNordTeamPrice: Record<string, unknown> = {
  interval: 'year',
  unitAmountMinorUnits: 6000,
  monthlyUnitAmountMinorUnits: 500,
  currency: 'EUR',
  taxBehavior: 'exclusive',
};

/**
 * Constant atelierNordTeamDetails
 *
 * @description
 * Atelier Nord on the annual Team plan with 18 of its 25 seats in use.
 *
 * @type {Record<string, unknown>}
 */
const atelierNordTeamDetails: Record<string, unknown> = {
  plan: 'team',
  status: 'active',
  version: 7,
  seats: { used: 18, limit: 25, quantity: 25 },
  price: atelierNordTeamPrice,
  billingPeriod: { start: '2026-03-01T00:00:00Z', end: '2027-03-01T00:00:00Z' },
  scheduledSeatChange: null,
  scheduledPlanChange: null,
  upcomingInvoice: {
    totalMinorUnits: 3500,
    currency: 'EUR',
    issuesAt: '2026-12-01T00:00:00Z',
    reason: 'seat-adjustment',
  },
  paymentMethod: { type: 'card', brand: 'visa', last4: '4242', expiryMonth: 8, expiryYear: 2028 },
  billingContact: {
    name: 'Atelier Nord',
    email: 'compta@ateliernord.fr',
    address: null,
    taxIds: [{ type: 'eu_vat', value: 'FR40123456789' }],
  },
  partial: [],
};

/**
 * Constant atelierNordTeamUsage
 *
 * @description
 * Atelier Nord on the Team plan before Billing measures the monthly counters.
 *
 * @type {Record<string, unknown>}
 */
const atelierNordTeamUsage: Record<string, unknown> = {
  plan: 'team',
  seats: { used: 18, limit: 25 },
  guestCount: 2,
  storage: { attachmentBytesUsed: 12400000000, limitBytes: 100000000000 },
};

describe('Billing plan catalog and subscription management', () => {
  it.each([
    ['public', GetBillingSubscriptionResponse],
    ['internal', GetBillingSubscriptionInternalResponse],
  ])('accepts %s monthly counters, absent or with an unlimited allowance', (_side, usage) => {
    expect(usage.safeParse(atelierNordTeamUsage).success).toBe(true);
    const measured: Record<string, unknown> = {
      ...atelierNordTeamUsage,
      period: { start: '2026-12-01T00:00:00Z', end: '2027-01-01T00:00:00Z' },
      apiCalls: { used: 48210, limit: 500000 },
      automationRuns: { used: 0, limit: null },
    };
    expect(usage.safeParse(measured).success).toBe(true);
    expect(usage.safeParse({ ...measured, apiCalls: { used: -1, limit: 500000 } }).success).toBe(
      false,
    );
    expect(usage.safeParse({ ...measured, apiCalls: { used: 3, limit: 0 } }).success).toBe(false);
    expect(usage.safeParse({ ...measured, automationRuns: { used: 3 } }).success).toBe(false);
    expect(usage.safeParse({ ...measured, period: { start: '2026-12-01' } }).success).toBe(false);
  });

  it.each([
    ['public', ListBillingPlansResponse],
    ['internal', ListBillingPlansInternalResponse],
  ])('accepts a %s catalog with a quotation plan and unknown future keys', (_side, catalog) => {
    const result: { success: boolean } = catalog.safeParse({
      plans: [
        {
          plan: 'team',
          availability: 'self-service',
          limits: {
            seatLimit: null,
            storageByteLimit: 100000000000,
            apiCallsPerMonth: 500000,
            automationRunsPerMonth: 10000,
            auditLogRetentionDays: 90,
          },
          features: ['on-demand-seats', 'a-later-feature'],
          prices: [atelierNordTeamPrice, { ...atelierNordTeamPrice, interval: 'quarter' }],
          defaultCheckoutInterval: 'year',
        },
        {
          plan: 'enterprise',
          availability: 'contact-sales',
          limits: {
            seatLimit: null,
            storageByteLimit: 1000000000000,
            apiCallsPerMonth: null,
            automationRunsPerMonth: null,
            auditLogRetentionDays: 730,
          },
          features: ['saml-sso'],
          prices: [],
          defaultCheckoutInterval: null,
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('refuses a price without currency code or with a negative amount', () => {
    const offer: (price: Record<string, unknown>) => unknown = (
      price: Record<string, unknown>,
    ): unknown => ({
      plans: [
        {
          plan: 'team',
          availability: 'self-service',
          limits: {
            seatLimit: null,
            storageByteLimit: null,
            apiCallsPerMonth: null,
            automationRunsPerMonth: null,
            auditLogRetentionDays: null,
          },
          features: [],
          prices: [price],
          defaultCheckoutInterval: 'year',
        },
      ],
    });
    expect(
      ListBillingPlansResponse.safeParse(offer({ ...atelierNordTeamPrice, currency: 'eur' }))
        .success,
    ).toBe(false);
    expect(
      ListBillingPlansResponse.safeParse(
        offer({ ...atelierNordTeamPrice, unitAmountMinorUnits: -1 }),
      ).success,
    ).toBe(false);
  });

  it.each([
    ['public', GetBillingSubscriptionDetailsResponse],
    ['internal', GetBillingSubscriptionDetailsInternalResponse],
  ])('accepts %s Team details and partial Free details', (_side, details) => {
    expect(details.safeParse(atelierNordTeamDetails).success).toBe(true);
    expect(
      details.safeParse({
        ...atelierNordTeamDetails,
        price: null,
        upcomingInvoice: null,
        partial: ['price', 'upcomingInvoice'],
      }).success,
    ).toBe(true);
    expect(
      details.safeParse({
        plan: 'free',
        status: 'none',
        version: 0,
        seats: { used: 3, limit: 10, quantity: null },
        price: null,
        billingPeriod: null,
        scheduledSeatChange: null,
        scheduledPlanChange: null,
        upcomingInvoice: null,
        paymentMethod: null,
        billingContact: null,
        partial: [],
      }).success,
    ).toBe(true);
  });

  it('keeps a card summary to its last four digits', () => {
    expect(
      GetBillingSubscriptionDetailsResponse.safeParse({
        ...atelierNordTeamDetails,
        paymentMethod: {
          type: 'card',
          brand: 'visa',
          last4: '4242424242424242',
          expiryMonth: 8,
          expiryYear: 2028,
        },
      }).success,
    ).toBe(false);
  });

  it('bounds the seat quantity and refuses unknown members', () => {
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 27 }).success).toBe(true);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 1 }).success).toBe(true);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 10000 }).success).toBe(true);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 0 }).success).toBe(false);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 10001 }).success).toBe(false);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 2.5 }).success).toBe(false);
    expect(UpdateBillingSeatsBody.safeParse({ quantity: 27, priceId: 'price_x' }).success).toBe(
      false,
    );
  });

  it('requires a quoted version and an idempotency key to change the seats', () => {
    const key: string = '019a7005-6f7a-7b8c-9d0e-1f2a3b4c5d50';
    expect(
      UpdateBillingSeatsHeader.safeParse({ 'If-Match': '"7"', 'Idempotency-Key': key }).success,
    ).toBe(true);
    expect(UpdateBillingSeatsHeader.safeParse({ 'Idempotency-Key': key }).success).toBe(false);
    expect(
      UpdateBillingSeatsHeader.safeParse({ 'If-Match': '7', 'Idempotency-Key': key }).success,
    ).toBe(false);
    expect(
      UpdateBillingSeatsHeader.safeParse({ 'If-Match': 'W/"7"', 'Idempotency-Key': key }).success,
    ).toBe(false);
    expect(UpdateBillingSeatsHeader.safeParse({ 'If-Match': '"7"' }).success).toBe(false);
  });

  it('accepts a portal return path on the web application only', () => {
    expect(OpenBillingPortalBody.safeParse({}).success).toBe(true);
    expect(
      OpenBillingPortalBody.safeParse({
        flow: 'payment-method-update',
        returnPath: '/fr/organization/billing',
      }).success,
    ).toBe(true);
    expect(
      OpenBillingPortalBody.safeParse({ returnPath: '/organization/billing?tab=1' }).success,
    ).toBe(true);
    for (const returnPath of [
      'https://example.com/organization/billing',
      '//example.com/organization/billing',
      '/\\example.com',
      'organization/billing',
      '/organization/billing#plans',
      '/organization/billing\n',
    ]) {
      expect(OpenBillingPortalBody.safeParse({ returnPath }).success).toBe(false);
    }
    expect(OpenBillingPortalBody.safeParse({ flow: 'subscription-cancel' }).success).toBe(false);
    expect(OpenBillingPortalBody.safeParse({ returnUrl: 'https://example.com' }).success).toBe(
      false,
    );
  });

  it('schedules only the self-service return to Free', () => {
    expect(ScheduleBillingPlanChangeBody.safeParse({ plan: 'free' }).success).toBe(true);
    expect(ScheduleBillingPlanChangeBody.safeParse({ plan: 'enterprise' }).success).toBe(false);
    expect(ScheduleBillingPlanChangeBody.safeParse({ plan: 'team' }).success).toBe(false);
    expect(
      ScheduleBillingPlanChangeBody.safeParse({ plan: 'free', effectiveAt: '2026-12-01T00:00:00Z' })
        .success,
    ).toBe(false);
    expect(
      ScheduleBillingPlanChangeResponse.safeParse({
        version: 8,
        scheduledPlanChange: { plan: 'free', effectiveAt: '2027-03-01T00:00:00Z' },
      }).success,
    ).toBe(true);
  });

  it.each([
    ['plan change', CancelBillingPlanChangeHeader],
    ['seat decrease', CancelBillingSeatChangeHeader],
  ])('requires a quoted version and a key to cancel the scheduled %s', (_change, header) => {
    const key: string = '019a7005-6f7a-7b8c-9d0e-1f2a3b4c5d51';
    expect(header.safeParse({ 'If-Match': '"8"', 'Idempotency-Key': key }).success).toBe(true);
    expect(header.safeParse({ 'If-Match': '"8"' }).success).toBe(false);
    expect(header.safeParse({ 'Idempotency-Key': key }).success).toBe(false);
  });

  it('keeps the seats until the renewal when a decrease is scheduled', () => {
    const decrease: Record<string, unknown> = {
      version: 8,
      seats: { used: 18, limit: 25, quantity: 25 },
      scheduledSeatChange: {
        requestedQuantity: 16,
        quantity: 18,
        effectiveAt: '2027-03-01T00:00:00Z',
      },
    };
    expect(UpdateBillingSeatsResponse.safeParse(decrease).success).toBe(true);
    expect(
      GetBillingSubscriptionDetailsResponse.safeParse({
        ...atelierNordTeamDetails,
        scheduledSeatChange: decrease['scheduledSeatChange'],
      }).success,
    ).toBe(true);
    expect(
      UpdateBillingSeatsResponse.safeParse({
        ...decrease,
        scheduledSeatChange: { requestedQuantity: 16, quantity: 18 },
      }).success,
    ).toBe(false);
  });

  it('lets the owner pick a monthly or annual Checkout and keeps the default without one', () => {
    expect(StartBillingCheckoutBody.safeParse({ plan: 'team' }).success).toBe(true);
    expect(StartBillingCheckoutBody.safeParse({ plan: 'team', interval: 'month' }).success).toBe(
      true,
    );
    expect(StartBillingCheckoutBody.safeParse({ plan: 'team', interval: 'year' }).success).toBe(
      true,
    );
    expect(StartBillingCheckoutBody.safeParse({ plan: 'team', interval: 'week' }).success).toBe(
      false,
    );
    expect(
      StartBillingCheckoutBody.safeParse({ plan: 'team', priceId: 'price_annual' }).success,
    ).toBe(false);
  });

  it('accepts the one-click sales request and bounds its optional fields', () => {
    expect(SubmitBillingSalesRequestBody.safeParse({}).success).toBe(true);
    expect(
      SubmitBillingSalesRequestBody.safeParse({
        plan: 'enterprise',
        teamSize: 200,
        message: 'Hébergement en France et SSO SAML.',
        contactEmail: 'compta@ateliernord.fr',
      }).success,
    ).toBe(true);
    expect(SubmitBillingSalesRequestBody.safeParse({ plan: 'team' }).success).toBe(false);
    expect(SubmitBillingSalesRequestBody.safeParse({ teamSize: 0 }).success).toBe(false);
    expect(SubmitBillingSalesRequestBody.safeParse({ message: 'a'.repeat(2001) }).success).toBe(
      false,
    );
    expect(SubmitBillingSalesRequestBody.safeParse({ contactEmail: 'compta' }).success).toBe(false);
    expect(SubmitBillingSalesRequestBody.safeParse({ organizationId: 'x' }).success).toBe(false);
  });
});
