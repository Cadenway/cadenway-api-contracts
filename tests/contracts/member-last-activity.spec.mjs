import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  USER_ACTIVITY_RECORDED_V1,
  eventSchemas,
} from '../../packages/contracts/src/generated/events/identity-service';
import { IntrospectTokenBody } from '../../packages/contracts/src/generated/validators/internal/identity-service';
import { ListMembersInternalResponse } from '../../packages/contracts/src/generated/validators/internal/organization-service';
import {
  GetMemberResponse,
  ListMembersResponse,
} from '../../packages/contracts/src/generated/validators/public/members';
import { dereference } from '../../scripts/lib/dereference.mjs';

// The column "Activité" of the member list: identity-service records a five-minute window of
// session activity per membership, organization-service keeps the latest one, and the member
// reads answer it to the owner and the admins only. The field stays optional so that an older
// gateway or organization-service still validates, and nullable for a member never seen.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('last activity of the members', () => {
  let members;
  let organization;
  let identityEvents;

  beforeAll(() => {
    members = dereference('openapi/public/members.yaml', repository);
    organization = dereference('openapi/internal/organization-service.yaml', repository);
    identityEvents = dereference('asyncapi/identity-service.yaml', repository);
  }, 60_000);

  it('accepts the documented member reads with a window, null or no field', () => {
    const page =
      members.paths['/v1/members'].get.responses['200'].content['application/json'].example;
    const queried =
      members.components.responses.ListMembersSuccess.content['application/json'].example;
    const read = members.components.examples.InesRobertRead.value;
    const { lastActiveAt: _lastActiveAt, ...withoutActivity } = read;

    expect(ListMembersResponse.parse(page)).toEqual(page);
    expect(ListMembersResponse.parse(queried)).toEqual(queried);
    expect(queried.items.map(({ lastActiveAt }) => lastActiveAt)).toContain(null);
    expect(GetMemberResponse.parse(read)).toEqual(read);
    expect(GetMemberResponse.safeParse(withoutActivity).success).toBe(true);
    expect(GetMemberResponse.safeParse({ ...read, lastActiveAt: 'yesterday' }).success).toBe(false);
  });

  it('keeps every documented window on a five-minute UTC boundary', () => {
    const page =
      members.paths['/v1/members'].get.responses['200'].content['application/json'].example;
    const windows = page.items.map(({ lastActiveAt }) => new Date(lastActiveAt));

    for (const window of windows) {
      expect(window.getUTCMinutes() % 5).toBe(0);
      expect(window.getUTCSeconds()).toBe(0);
    }
  });

  it("passes the gateway organization-service's member page with its window", () => {
    const page =
      organization.components.responses.ListMembersSuccess.content['application/json'].example;

    expect(ListMembersInternalResponse.parse(page)).toEqual(page);
    expect(page.items[0].lastActiveAt).toBe('2026-11-24T08:10:00Z');
  });

  it('records activity only for an introspection the gateway marks', () => {
    const token = 'example-session-token';

    expect(IntrospectTokenBody.parse({ token })).toEqual({ token, recordActivity: false });
    expect(IntrospectTokenBody.parse({ token, recordActivity: true })).toEqual({
      token,
      recordActivity: true,
    });
    expect(IntrospectTokenBody.safeParse({ token, recordActivity: 'yes' }).success).toBe(false);
  });

  it('publishes one window per membership, scoped to its organization', () => {
    const message = identityEvents.components.messages.userActivityRecordedV1;
    const [{ payload }] = message.examples;
    const schema = eventSchemas[USER_ACTIVITY_RECORDED_V1];

    expect(identityEvents.channels.userActivityRecordedV1.address).toBe(
      `evt.${USER_ACTIVITY_RECORDED_V1}`,
    );
    expect(schema.parse(payload)).toEqual(payload);
    expect(schema.safeParse({ ...payload, organizationId: null }).success).toBe(false);
    const { memberId: _memberId, ...withoutMember } = payload;
    expect(schema.safeParse(withoutMember).success).toBe(false);
    expect(new Date(payload.lastActiveAt).getTime()).toBeLessThanOrEqual(
      new Date(payload.occurredAt).getTime(),
    );
  });
});
