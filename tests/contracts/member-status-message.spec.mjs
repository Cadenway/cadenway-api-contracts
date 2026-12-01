import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  LookupStatusMessagesInternalBody,
  LookupStatusMessagesInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/identity-service';
import { ListAccountMembershipsInternalResponse } from '../../packages/contracts/src/generated/validators/internal/organization-service';
import {
  GetMemberResponse,
  ListMembersResponse,
} from '../../packages/contracts/src/generated/validators/public/members';
import { dereference } from '../../scripts/lib/dereference.mjs';

// Colleagues read the status message of a member on the member routes, which the gateway composes
// from identity-service's lookup; realtime-gateway lists the memberships of an account to tell
// each of its organizations. The fields stay optional so that an older gateway still validates.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('status messages on the member routes', () => {
  let members;
  let identity;
  let organization;

  beforeAll(() => {
    members = dereference('openapi/public/members.yaml', repository);
    identity = dereference('openapi/internal/identity-service.yaml', repository);
    organization = dereference('openapi/internal/organization-service.yaml', repository);
  }, 60_000);

  it('accepts the documented member reads, with and without a message', () => {
    const page =
      members.paths['/v1/members'].get.responses['200'].content['application/json'].example;
    const read = members.components.examples.InesRobertRead.value;

    expect(ListMembersResponse.parse(page)).toEqual(page);
    expect(GetMemberResponse.parse(read)).toEqual(read);
    expect(page.items.map(({ statusMessageVersion }) => statusMessageVersion)).toEqual([4, 2, 0]);
  });

  it('keeps a member without status message fields valid', () => {
    const {
      statusMessage: _message,
      statusMessageVersion: _version,
      ...member
    } = members.components.examples.InesRobertRead.value;

    expect(GetMemberResponse.safeParse(member).success).toBe(true);
  });

  it('refuses a negative status message version', () => {
    const read = members.components.examples.InesRobertRead.value;

    expect(GetMemberResponse.safeParse({ ...read, statusMessageVersion: -1 }).success).toBe(false);
  });

  it('marks the member reads as private and not storable', () => {
    const header = (response) => response.headers?.['Cache-Control']?.schema?.const;

    expect(header(members.paths['/v1/members'].get.responses['200'])).toBe('private, no-store');
    expect(header(members.components.responses.ListMembersSuccess)).toBe('private, no-store');
    expect(header(members.paths['/v1/members/{memberId}'].get.responses['200'])).toBe(
      'private, no-store',
    );
  });

  it('documents an identity-service failure as the 503 of the member reads', () => {
    const reads = [
      members.paths['/v1/members'].get,
      members.paths['/v1/members'].query,
      members.paths['/v1/members/{memberId}'].get,
    ];

    for (const operation of reads) {
      const { examples } = operation.responses['503'].content['application/problem+json'];
      expect(
        Object.values(examples)
          .map(({ value }) => value.details.service)
          .sort(),
      ).toEqual(['identity-service', 'organization-service']);
    }
  });

  it("bounds identity-service's lookup and requires a version per result", () => {
    const operation = identity.paths['/internal/v1/status-messages/lookup'].post;
    const result = operation.responses['200'].content['application/json'].example;
    const ids = Array.from({ length: 101 }, () => result.items[0].userId);

    expect(LookupStatusMessagesInternalBody.safeParse({ userIds: ids.slice(0, 100) }).success).toBe(
      true,
    );
    expect(LookupStatusMessagesInternalBody.safeParse({ userIds: ids }).success).toBe(false);
    expect(LookupStatusMessagesInternalResponse.parse(result)).toEqual(result);
    const { version: _version, ...withoutVersion } = result.items[0];
    expect(
      LookupStatusMessagesInternalResponse.safeParse({ items: [withoutVersion] }).success,
    ).toBe(false);
  });

  it('answers an empty lookup with no result instead of failing', () => {
    expect(LookupStatusMessagesInternalBody.safeParse({ userIds: [] }).success).toBe(true);
    expect(LookupStatusMessagesInternalResponse.parse({ items: [] })).toEqual({ items: [] });
  });

  it('leaves membership to the gateway: no organization refusal from identity-service', () => {
    const { responses } = identity.paths['/internal/v1/status-messages/lookup'].post;

    expect(Object.keys(responses).sort()).toEqual(['200', '400', '401', '403']);
  });

  it("lists an account's memberships as organization and membership ids only", () => {
    const page =
      organization.paths['/internal/v1/users/{userId}/memberships'].get.responses['200'].content[
        'application/json'
      ].example;
    const [membership] = page.items;

    expect(ListAccountMembershipsInternalResponse.parse(page)).toEqual(page);
    expect(Object.keys(membership).sort()).toEqual(['memberId', 'organizationId']);
  });
});
