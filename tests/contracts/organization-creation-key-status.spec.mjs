import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { dereference } from '../../scripts/lib/dereference.mjs';

// Pins the proof that a gateway honoured the Idempotency-Key of an organization creation: every
// answer of a keyed creation can carry Idempotency-Key-Status, the keyed internal route always
// sets it, and neither the unkeyed internal route nor the other organization routes declare it, so
// a 201 without it reveals a gateway that ignored the key.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const publicSpec = dereference('openapi/public/organizations.yaml', repository);
const internalSpec = dereference('openapi/internal/organization-service.yaml', repository);
const STATUSES = ['recorded', 'replayed', 'refused'];

/**
 * Returns the `Idempotency-Key-Status` header an answer declares, if any.
 *
 * @param {Record<string, any>} operation - Dereferenced operation.
 * @param {string} status - Response status.
 * @returns {Record<string, any> | undefined} The header declaration.
 */
function keyStatus(operation, status) {
  return operation.responses[status].headers?.['Idempotency-Key-Status'];
}

/**
 * Collapses the line breaks and runs of spaces of a description, so that wording checks do not
 * depend on how the block scalar wraps.
 *
 * @param {string} text - Description of a spec.
 * @returns {string} The same prose on one line.
 */
function prose(text) {
  return text.replace(/\s+/gu, ' ');
}

describe('proof that the key of an organization creation was honoured', () => {
  const create = publicSpec.paths['/v1/organizations'].post;
  const legacy = internalSpec.paths['/internal/v1/organizations'].post;
  const keyed = internalSpec.paths['/internal/v1/organization-creations'].post;

  it('declares the status on every answer of the public creation, optional for unkeyed requests', () => {
    for (const status of ['201', '404', '409', '422', '429']) {
      const header = keyStatus(create, status);

      expect(header, status).toBeDefined();
      expect(header.required, status).toBe(false);
      expect(header.schema['x-extensible-enum'], status).toEqual(STATUSES);
    }
    expect(keyStatus(create, '503')).toBeUndefined();
  });

  it('keeps the public key optional', () => {
    const key = create.parameters.find((parameter) => parameter.name === 'Idempotency-Key');

    expect(key.in).toBe('header');
    expect(key.required).toBe(false);
  });

  it('sets the status on every keyed internal answer given at or after the replay lookup', () => {
    for (const status of ['201', '404', '409', '422', '429']) {
      const header = keyStatus(keyed, status);

      expect(header, status).toBeDefined();
      expect(header.required, status).toBe(true);
      expect(header.schema['x-extensible-enum'], status).toEqual(STATUSES);
    }
    expect(keyStatus(keyed, '400')).toBeUndefined();
  });

  it('never declares the key nor its status on the unkeyed internal route', () => {
    expect(
      (legacy.parameters ?? []).some((parameter) => parameter.name === 'Idempotency-Key'),
    ).toBe(false);
    for (const status of Object.keys(legacy.responses)) {
      expect(keyStatus(legacy, status), status).toBeUndefined();
    }
  });

  it('requires the gateway to let browsers send the key and read its status and Retry-After', () => {
    const gateway = publicSpec.info['x-consumers'].find(
      (consumer) => consumer.repository === 'cadenway-api-gateway',
    );
    const publicText = prose(create.description);

    expect(publicText).toContain('`Access-Control-Allow-Headers`');
    expect(publicText).toContain(
      'exposes `Idempotency-Key-Status` and `Retry-After` (`Access-Control-Expose-Headers`)',
    );
    expect(publicText).toContain('reads `Idempotency-Key-Status` and `Retry-After` on the answers');
    expect(gateway.uses).toContain(
      'Allows Idempotency-Key in the CORS preflight and exposes Idempotency-Key-Status and Retry-After',
    );
  });

  it('requires a UUIDv7 key on the public and the keyed internal routes', () => {
    const publicKey = create.parameters.find((parameter) => parameter.name === 'Idempotency-Key');
    const internalKey = keyed.parameters.find((parameter) => parameter.name === 'Idempotency-Key');

    for (const key of [publicKey, internalKey]) {
      expect(key.schema.format).toBe('uuid');
      expect(new RegExp(key.schema.pattern, 'u').test('019afb2c-4d1e-7a3b-8c5d-6e7f8a9b0c1d')).toBe(
        true,
      );
      expect(new RegExp(key.schema.pattern, 'u').test('3b9d5f71-6a2c-4e8b-9d0f-2a4c6e8b0d13')).toBe(
        false,
      );
    }
    expect(prose(create.description)).toContain(
      '**Key format.** On this operation the key is a UUIDv7',
    );
    expect(prose(keyed.description)).toContain('The key is a UUIDv7');
  });

  it('bounds retries by a server window checked after the replay lookup', () => {
    for (const text of [prose(create.description), prose(keyed.description)]) {
      const replay = text.indexOf('1. A replay record of this');
      const running = text.indexOf('2. A request with this');
      const window = text.indexOf('3. Retry window');

      expect(replay).toBeGreaterThan(-1);
      expect(running).toBeGreaterThan(replay);
      expect(window).toBeGreaterThan(running);
      expect(text).toContain('Then, whatever `T` is:');
      expect(text).toContain('`N - 1 hour <= T <= N + 5 minutes`');
      expect(text).toContain('`422 idempotency.key-expired`');
      expect(text).toContain('`N <= T + 1 hour <= C + 1 hour 5 minutes`');
      expect(text).toContain('24 hours counted from the commit');
    }
  });

  it('declares key-expired with key-reused on both creation routes', () => {
    for (const operation of [create, keyed]) {
      const examples = Object.values(
        operation.responses['422'].content['application/problem+json'].examples,
      );
      const codes = examples.map((example) => example.value.code);

      expect(codes).toContain('idempotency.key-reused');
      expect(codes).toContain('idempotency.key-expired');
    }
  });

  it('keeps the client deadline a courtesy, not the safety bound', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain('**Automatic retry deadline.**');
    expect(publicText).toContain('1 hour after the first submission of that key');
    expect(publicText).toContain(
      'This deadline is a courtesy of the client and not the safety bound.',
    );
    expect(publicText).not.toContain('23 hours');
    expect(prose(keyed.description)).toContain('is a courtesy, not this bound');
  });

  it('resolves a pending creation only by an answer that carries the status', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      'Only an answer that carries `Idempotency-Key-Status` comes from the creation itself and can resolve it',
    );
    expect(publicText).toContain(
      'It never resolves a pending creation, and the outcome stays unknown:',
    );
    expect(publicText).toContain(
      '`401`: sending pauses until the person has signed in again as the same account.',
    );
    expect(publicText).toContain(
      '`400`, `403` or any other status: terminal, automatic sending stops.',
    );
    expect(publicText).toContain('never carry it, since they say nothing about the creation');
  });

  it('leaves the outcome unknown after key-expired', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      '`refused` on `422 idempotency.key-expired`: the retry window of the key has closed. It is not a final answer of the creation.',
    );
    expect(publicText).toContain(
      'When an earlier sending of the key got no answer, its outcome stays unknown',
    );
  });

  it('separates temporary conditions, which pause, from terminal ones, which end the entry', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      'Temporary conditions keep the entry and only pause sending, which resumes once they clear: a reauthentication pending after a `401`, another account signed in, a wait for `Retry-After`',
    );
    expect(publicText).toContain(
      'Terminal conditions end the entry: replay protection not proven, the automatic retry deadline passed, `422 idempotency.key-expired`, an explicit sign-out of its account',
    );
  });

  it('binds a pending creation to the account that submitted it', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain('the `id` of the account that submitted it (`GET /v1/me`)');
    expect(publicText).toContain(
      'While another account is signed in, the entry is kept and never sent: a temporary condition.',
    );
    expect(publicText).toContain(
      'An explicit sign-out of its account is terminal: it clears the entry',
    );
    expect(prose(keyed.description)).toContain('only as the account that submitted it');
  });
  it('lets only organization-service set the status, never the gateway', () => {
    const mapping = prose(internalSpec.info.description);
    const publicText = prose(create.description);

    expect(mapping).toContain(
      'The gateway never adds the header: only organization-service sets it, on the answers it gives at or after the replay lookup',
    );
    expect(prose(keyed.description)).toContain(
      'The gateway passes the header on as received and never adds it',
    );
    expect(publicText).toContain(
      'Only organization-service sets it, on the answers it gives at or after the replay lookup; the gateway passes it on and never adds it.',
    );
    expect(mapping).not.toContain('setting `refused`');
  });

  it('turns an internal answer without the status into a 503 without it', () => {
    const mapping = prose(internalSpec.info.description);

    expect(mapping).toContain(
      'An answer of the keyed route without the header (a `401` or `403` of the internal token guard, a `400` of its request validation, a `5xx`) or no answer at all leaves the outcome unknown: the gateway answers `503 upstream.unavailable` (`details.service`: `organization-service`) with `Retry-After` and without the header, and never surfaces an internal authentication failure as a public `401` or `403`.',
    );
    expect(prose(keyed.description)).toContain(
      'The answers given before the lookup never carry it: the refusals of the internal token guard (`401`, `403`) and the `400` of the request validation.',
    );
    expect(prose(create.description)).toContain(
      'the gateway answers `503 upstream.unavailable` with `Retry-After` and without the header, never a `401` or a `403`.',
    );
  });

  it('wakes a paused creation after a 503 even without Retry-After', () => {
    const publicText = prose(create.description);
    const retryAfter = create.responses['503'].headers['Retry-After'];

    expect(publicText).toContain(
      'Every `503` the gateway returns for a keyed creation carries it.',
    );
    expect(publicText).toContain(
      'When it is absent anyway, sending pauses for 30 seconds, then doubles the pause on each such answer, up to 5 minutes, and never past the automatic retry deadline.',
    );
    expect(prose(retryAfter.description)).toContain(
      'Always present on a `503` to a request carrying `Idempotency-Key`',
    );
    expect(prose(internalSpec.info.description)).toContain(
      'Every `503` the gateway returns for a keyed creation carries `Retry-After`.',
    );
  });

  it('treats key-reused as a known creation that cannot be replayed', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      '`refused` on `422 idempotency.key-reused`: a replay record exists for this key with another body, so an organization was created by an earlier submission of the key, but this answer cannot replay it. The outcome is known to be a creation; terminal.',
    );
    expect(publicText).toContain(
      'tells the person that an organization was already created by an earlier submission and shows their organizations',
    );
    expect(publicText).not.toContain('`422 idempotency.key-reused` and the other `422`');
    expect(prose(create.responses['422'].description)).not.toContain(
      'already used with another body. Nothing was created.',
    );
  });

  it('keeps the status to the creation among the organization routes', () => {
    const update = publicSpec.paths['/v1/organization'].patch;

    for (const status of Object.keys(update.responses)) {
      expect(keyStatus(update, status), status).toBeUndefined();
    }
  });
});
