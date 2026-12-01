import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';
import * as zod from 'zod';

import { eventSchemas } from '../../packages/contracts/src/generated/events/realtime-gateway';
import { dereference } from '../../scripts/lib/dereference.mjs';

// realtime-gateway relays identity-service's account fact to the account's own connections as an
// empty notice: the producer's id, time and status message version survive, the personal text
// does not, and the notice never targets an organization room.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NOTICE = 'user.status-message-changed.v1';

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

describe('status message relay of the realtime gateway', () => {
  let gateway;
  let identity;
  let socket;
  let notice;

  beforeAll(() => {
    gateway = dereference('asyncapi/realtime-gateway.yaml', repository);
    identity = dereference('asyncapi/identity-service.yaml', repository);
    socket = gateway['x-cadenway-socket-io'];
    notice = socket.serverEvents.change.notices[NOTICE];
  }, 60_000);

  it("consumes identity-service's fact on its own subject", () => {
    expect(gateway.channels.userStatusMessageChangedV1.address).toBe(
      identity.channels.userStatusMessageChangedV1.address,
    );
    expect(gateway.operations.receiveUserStatusMessageChangedV1.action).toBe('receive');
    expect(Object.keys(eventSchemas)).toContain(NOTICE);
  });

  it('sends the notice to personal rooms only, without data', () => {
    expect(notice.rooms).toEqual(['member:<memberId>']);
    const data = zod.fromJSONSchema(resolveLocal(gateway, notice.data));

    expect(data.safeParse({}).success).toBe(true);
    expect(data.safeParse({ text: 'En réunion' }).success).toBe(false);
    expect(data.safeParse({ userId: '019a5f3c-8d2e-7c4a-9b1f-3e5d7a9c1b30' }).success).toBe(false);
  });

  it("keeps the producer's id, time and version in the documented example", () => {
    const example = socket.examples.statusMessageChanged;
    const envelope = zod.fromJSONSchema(resolveLocal(gateway, socket.serverEvents.change.envelope));
    const fact = identity.components.messages.userStatusMessageChangedV1.examples.find(
      ({ name }) => name === 'set',
    ).payload;

    expect(envelope.safeParse(example).success).toBe(true);
    expect(example).toEqual({
      id: fact.id,
      type: NOTICE,
      at: fact.occurredAt,
      version: fact.version,
      data: {},
    });
  });
});
