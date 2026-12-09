import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';
import * as zod from 'zod';

import { eventSchemas } from '../../packages/contracts/src/generated/events/realtime-gateway';
import { dereference } from '../../scripts/lib/dereference.mjs';

// realtime-gateway relays identity-service's account fact twice: to the account's own connections
// as an empty notice, and to the room of each organization of the account as a notice that names
// only the membership of that organization. The producer's time and status message version
// survive, the personal text does not, and no notice names another organization.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PERSONAL = 'user.status-message-changed.v1';
const ORGANIZATION = 'member.status-message-changed.v1';
const URL_NAMESPACE = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';
const ATELIER_NORD = '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b2f';

/**
 * Resolves the local `$ref` of the Socket.IO extension, which the AsyncAPI bundler leaves as is.
 *
 * @param {Record<string, unknown>} document Bundled AsyncAPI document.
 * @param {unknown} node Schema that may be a local reference.
 * @returns {unknown} The referenced schema, or the node itself.
 */
function resolveLocal(document, node) {
  const reference = node?.$ref;
  if (typeof reference !== 'string') return node;
  return reference
    .replace(/^#\//, '')
    .split('/')
    .reduce((target, key) => target[key], document);
}

/**
 * Computes a name-based UUID version 5 (RFC 9562), as the gateway derives its own notice ids.
 *
 * @param {string} name Name to hash.
 * @param {string} namespace Namespace UUID.
 * @returns {string} The UUID, in lowercase.
 */
function uuidV5(name, namespace) {
  const bytes = createHash('sha1')
    .update(Buffer.from(namespace.replaceAll('-', ''), 'hex'))
    .update(name, 'utf8')
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

describe('status message relay of the realtime gateway', () => {
  let gateway;
  let identity;
  let members;
  let socket;
  let envelope;
  let fact;

  beforeAll(() => {
    gateway = dereference('asyncapi/realtime-gateway.yaml', repository);
    identity = dereference('asyncapi/identity-service.yaml', repository);
    members = dereference('openapi/public/members.yaml', repository);
    socket = gateway['x-cadenway-socket-io'];
    envelope = zod.fromJSONSchema(resolveLocal(gateway, socket.serverEvents.change.envelope));
    fact = identity.components.messages.userStatusMessageChangedV1.examples.find(
      ({ name }) => name === 'set',
    ).payload;
  }, 60_000);

  it("consumes identity-service's fact on its own subject", () => {
    expect(gateway.channels.userStatusMessageChangedV1.address).toBe(
      identity.channels.userStatusMessageChangedV1.address,
    );
    expect(gateway.operations.receiveUserStatusMessageChangedV1.action).toBe('receive');
    expect(Object.keys(eventSchemas)).toContain(PERSONAL);
  });

  it('derives the gateway notice ids as documented', () => {
    expect(
      uuidV5(
        'urn:cadenway:list.tasks-changed.v1:019a7005-6f7a-7b8c-9d0e-1f2a3b4c5d06',
        URL_NAMESPACE,
      ),
    ).toBe(socket.examples.listTasksChanged.id);
  });

  describe('personal notice', () => {
    it('goes to personal rooms only, without data', () => {
      const notice = socket.serverEvents.change.notices[PERSONAL];
      const data = zod.fromJSONSchema(resolveLocal(gateway, notice.data));

      expect(notice.rooms).toEqual(['member:<memberId>']);
      expect(data.safeParse({}).success).toBe(true);
      expect(data.safeParse({ text: 'In a meeting' }).success).toBe(false);
      expect(data.safeParse({ userId: fact.userId }).success).toBe(false);
    });

    it("keeps the producer's id, time and version in the documented example", () => {
      const example = socket.examples.statusMessageChanged;

      expect(envelope.safeParse(example).success).toBe(true);
      expect(example).toEqual({
        id: fact.id,
        type: PERSONAL,
        at: fact.occurredAt,
        version: fact.version,
        data: {},
      });
    });
  });

  describe('organization notice', () => {
    it('goes to organization rooms only, naming only the membership', () => {
      const notice = socket.serverEvents.change.notices[ORGANIZATION];
      const data = zod.fromJSONSchema(resolveLocal(gateway, notice.data));
      const memberId = '019a5f3d-1a2b-7c3d-8e4f-5a6b7c8d9e40';

      expect(notice.rooms).toEqual(['org:<organizationId>']);
      expect(data.safeParse({ memberId }).success).toBe(true);
      expect(data.safeParse({}).success).toBe(false);
      expect(data.safeParse({ memberId, organizationId: ATELIER_NORD }).success).toBe(false);
      expect(data.safeParse({ memberId, userId: fact.userId }).success).toBe(false);
      expect(data.safeParse({ memberId, text: 'In a meeting' }).success).toBe(false);
    });

    it("keeps the producer's time and version under its own id in the documented example", () => {
      const example = socket.examples.memberStatusMessageChanged;
      const [owner] =
        members.components.responses.ListMembersSuccess.content['application/json'].example.items;

      expect(envelope.safeParse(example).success).toBe(true);
      expect(owner.userId).toBe(fact.userId);
      expect(example).toEqual({
        id: uuidV5(`urn:cadenway:${ORGANIZATION}:${ATELIER_NORD}:${fact.id}`, URL_NAMESPACE),
        type: ORGANIZATION,
        at: fact.occurredAt,
        version: fact.version,
        data: { memberId: owner.id },
      });
      expect(example.id).not.toBe(socket.examples.statusMessageChanged.id);
      expect(owner.statusMessageVersion).toBe(example.version);
    });
  });
});
