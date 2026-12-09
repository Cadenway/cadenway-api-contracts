import { describe, expect, it } from 'vitest';

import * as internalValidators from '../../packages/contracts/src/generated/validators/internal/organization-service';
import {
  CreateOrganizationInternalBody,
  CreateOrganizationKeyedInternalBody,
  CreateOrganizationKeyedInternalHeader,
  CreateOrganizationKeyedInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/organization-service';
import {
  CreateOrganizationBody,
  CreateOrganizationHeader,
  CreateOrganizationResponse,
} from '../../packages/contracts/src/generated/validators/public/organizations';

// Pins what organization-service, the gateway and the web application rely on to retry the
// creation of an organization without ever creating a second one: an optional key on the public
// route, a required key on the keyed internal route, and the same body and answer on both, so
// that a replay is the original 201.

/**
 * Constant KEY
 *
 * @description
 * Idempotency key the web application chose for one submission of the creation form: a UUIDv7
 * whose timestamp is the instant it was generated.
 *
 * @type {string}
 */
const KEY: string = '019afb2c-4d1e-7a3b-8c5d-6e7f8a9b0c1d';

/**
 * Constant NOT_V7
 *
 * @description
 * Keys the creation refuses because they are not UUIDv7: a UUIDv4, an empty value, free text,
 * non-ASCII text and a long opaque string.
 *
 * @type {readonly string[]}
 */
const NOT_V7: readonly string[] = [
  '3b9d5f71-6a2c-4e8b-9d0f-2a4c6e8b0d13',
  '',
  'a key',
  'key',
  'k'.repeat(255),
];

/**
 * Constant CREATION
 *
 * @description
 * The creation of Atelier Nord from the mockup, with two invited colleagues.
 *
 * @type {Record<string, unknown>}
 */
const CREATION: Record<string, unknown> = {
  name: 'Atelier Nord',
  teamSize: '6-20',
  primaryUse: 'product-engineering',
  inviteEmails: ['ines.robert@ateliernord.fr', 'hugo.dubois@ateliernord.fr'],
};

/**
 * Constant CREATED
 *
 * @description
 * The `201` body of that creation, which a replay with the same key returns unchanged.
 *
 * @type {Record<string, unknown>}
 */
const CREATED: Record<string, unknown> = {
  organization: {
    id: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b2f',
    name: 'Atelier Nord',
    slug: 'atelier-nord',
    description: null,
    website: null,
    defaultLanguage: 'fr',
    plan: 'free',
    memberCount: 1,
    role: 'owner',
    createdAt: '2026-03-02T09:00:00Z',
    version: 1,
  },
  invitations: [
    {
      email: 'ines.robert@ateliernord.fr',
      outcome: 'invited',
      invitationId: '019a6b10-3c4d-7e5f-8a6b-7c8d9e0f1a73',
    },
    {
      email: 'hugo.dubois@ateliernord.fr',
      outcome: 'invited',
      invitationId: '019a6b10-3c4d-7e5f-8a6b-7c8d9e0f1a74',
    },
  ],
};

describe('retries of the creation of an organization', () => {
  it('accepts a public creation with or without an idempotency key', () => {
    expect(CreateOrganizationHeader.safeParse({}).success).toBe(true);
    expect(CreateOrganizationHeader.safeParse({ 'Idempotency-Key': KEY }).success).toBe(true);
    expect(CreateOrganizationHeader.safeParse({ 'idempotency-key': KEY }).success).toBe(true);
  });

  it('accepts only a UUIDv7 as the public key, in either case', () => {
    expect(
      CreateOrganizationHeader.safeParse({ 'Idempotency-Key': KEY.toUpperCase() }).success,
    ).toBe(true);
    for (const key of NOT_V7) {
      expect(CreateOrganizationHeader.safeParse({ 'Idempotency-Key': key }).success, key).toBe(
        false,
      );
    }
  });
  it('requires the key on the keyed internal route only', () => {
    expect(
      CreateOrganizationKeyedInternalHeader.safeParse({ 'idempotency-key': KEY }).success,
    ).toBe(true);
    expect(CreateOrganizationKeyedInternalHeader.safeParse({}).success).toBe(false);
    for (const key of NOT_V7) {
      expect(
        CreateOrganizationKeyedInternalHeader.safeParse({ 'idempotency-key': key }).success,
        key,
      ).toBe(false);
    }
    expect('CreateOrganizationInternalHeader' in internalValidators).toBe(false);
  });

  it('takes the same body on the public, the internal and the keyed internal routes', () => {
    const parsed: unknown = CreateOrganizationBody.parse(CREATION);

    expect(CreateOrganizationInternalBody.parse(CREATION)).toEqual(parsed);
    expect(CreateOrganizationKeyedInternalBody.parse(CREATION)).toEqual(parsed);
    expect(CreateOrganizationKeyedInternalBody.parse({ name: 'Atelier Nord' })).toEqual(
      CreateOrganizationInternalBody.parse({ name: 'Atelier Nord' }),
    );
    expect(CreateOrganizationKeyedInternalBody.safeParse({}).success).toBe(false);
  });

  it('replays the original answer with the same organization on both sides', () => {
    expect(CreateOrganizationKeyedInternalResponse.parse(CREATED)).toEqual(CREATED);
    expect(CreateOrganizationResponse.parse(CREATED)).toEqual(CREATED);
    expect(
      CreateOrganizationKeyedInternalResponse.safeParse({ ...CREATED, organization: undefined })
        .success,
    ).toBe(false);
  });
});
