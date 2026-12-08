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
const authSpec = dereference('openapi/public/auth.yaml', repository);
const components = dereference('components/http.yaml', repository).components;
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

  it('treats key-reused as an earlier final answer that cannot be replayed', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      '`refused` on `422 idempotency.key-reused`: a final answer is recorded for this key with another body, a creation or a refusal, and this answer cannot replay it, so an earlier submission of the key may have created an organization. Terminal.',
    );
    expect(publicText).toContain(
      'never creates again by itself, tells the person that an earlier submission may already have created the organization and shows their organizations',
    );
    expect(publicText).not.toContain('`422 idempotency.key-reused` and the other `422`');
    expect(prose(create.responses['422'].description)).not.toContain(
      'already used with another body. Nothing was created.',
    );
  });

  it('records the final refusals of a keyed creation and replays them', () => {
    for (const text of [prose(create.description), prose(keyed.description)]) {
      expect(text).toContain(
        'final refusals of the creation (`404 user.not-synchronized`, `409 organization.slug-taken`, a `422` of the name, the address or the invitations, `429 invitation.daily-limit-reached`)',
      );
      expect(text).toContain(
        'kept 24 hours from their commit like a success, and replayed to any later request with the same key and an equivalent body, a delayed original included.',
      );
      expect(text).toContain(
        'A `refused` final answer proves that nothing was created with this key, now or later.',
      );
      expect(text).toContain('A key therefore has at most one final answer');
      expect(text).not.toContain('Only a `201` is stored');
    }
    expect(prose(create.description)).toContain(
      '`replayed` on a refusal (`404`, `409 organization.slug-taken`, a `422` other than those of the key, `429`): the recorded final refusal of the key',
    );
    expect(prose(components.headers.IdempotencyKeyStatus.description)).toContain(
      'a recorded refusal with its own status; nothing ran again',
    );
  });

  it('replays the recorded refusal to an original delivered after a refused retry', () => {
    expect(prose(create.description)).toContain(
      'an original held on the way and delivered after a refused retry gets the recorded refusal, replayed.',
    );
    expect(prose(keyed.description)).toContain(
      'an original delivered after a refused retry gets the recorded refusal, replayed.',
    );
  });

  it('records no answer that is not final', () => {
    for (const text of [prose(create.description), prose(keyed.description)]) {
      expect(text).toContain(
        'Not recorded, since none is a final answer: `409 idempotency.request-in-progress`, `422 idempotency.key-expired`, `422 idempotency.key-reused`, `429 organization.keyed-creation-limit-reached`, a `5xx` or a timeout, and any answer without `Idempotency-Key-Status`.',
      );
    }
  });

  it('declares the support signal on GET /v1/me and exposes it to browsers', () => {
    const me = authSpec.paths['/v1/me'].get;
    const header = me.responses['200'].headers['Idempotency-Key-Support'];
    const authGateway = authSpec.info['x-consumers'].find(
      (consumer) => consumer.repository === 'cadenway-api-gateway',
    );
    const organizationsGateway = publicSpec.info['x-consumers'].find(
      (consumer) => consumer.repository === 'cadenway-api-gateway',
    );

    expect(header.required).toBe(false);
    expect(header.schema.type).toBe('string');
    expect(header.schema.examples).toEqual(['organization-creation']);
    expect(prose(me.description)).toContain(
      "The gateway's CORS policy exposes it (`Access-Control-Expose-Headers`) to the allowed web origins.",
    );
    expect(authGateway.uses).toContain(
      'Adds Idempotency-Key-Support (organization-creation) to GET /v1/me answers',
    );
    expect(organizationsGateway.uses).toContain(
      'adds Idempotency-Key-Support (organization-creation) to GET /v1/me answers and exposes it',
    );
    expect(prose(create.description)).toContain(
      'exposes `Idempotency-Key-Support` on `GET /v1/me`',
    );
    expect(prose(internalSpec.info.description)).toContain(
      'Only a release with this mapping adds `Idempotency-Key-Support: organization-creation` to `GET /v1/me` answers, and exposes it',
    );
  });

  it('proves replay protection by the support signal or by a keyed answer', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      'It is proven for a session in either of two ways, as long as the web application has received since no `201` to a keyed creation without `Idempotency-Key-Status`: - the latest `GET /v1/me` answer of the session carries `organization-creation` in `Idempotency-Key-Support` (`openapi/public/auth.yaml`); - an answer to a keyed creation of the session carried `Idempotency-Key-Status`.',
    );
    expect(publicText).toContain(
      'such a release never creates without replay protection, because that route either creates once and replays afterwards',
    );
    expect(publicText).toContain(
      'A later `GET /v1/me` answer without the signal withdraws the proof for later submissions, unless a keyed creation answer gave it; an entry already pending keeps following its own rules.',
    );
  });

  it('resends the lost first creation of a session when GET /v1/me carried the signal', () => {
    expect(prose(create.description)).toContain(
      'so the first creation of a session whose answer is lost is resent automatically, with the same key and body, when that answer carried the signal.',
    );
  });

  it('leaves no response of the keyed creation saying that a refusal is not stored', () => {
    const stale = /may run again|nothing is stored|or stored\b|Only a `201` is stored/iu;

    for (const operation of [create, keyed]) {
      expect(prose(operation.description)).not.toMatch(stale);
      for (const [status, response] of Object.entries(operation.responses)) {
        expect(prose(response.description), status).not.toMatch(stale);
      }
    }
  });

  it('says on each refusal response that the refusal is recorded and replayed', () => {
    const recorded = 'recorded as the final answer of the key and replayed';

    for (const operation of [create, keyed]) {
      for (const status of ['404', '409', '422', '429']) {
        expect(prose(operation.responses[status].description), status).toContain(recorded);
      }
    }
  });

  it('bounds fresh keys by a per-account replay record budget', () => {
    for (const [operation, owner] of [
      [create, 'account'],
      [keyed, 'user'],
    ]) {
      const text = prose(operation.description);
      const examples = Object.values(
        operation.responses['429'].content['application/problem+json'].examples,
      );

      expect(text).toContain('4. Replay record budget, for a fresh key only');
      expect(text).toContain(`the budget of the ${owner} is used up`);
      expect(text).toContain('5. The creation runs.');
      expect(text).toContain(
        'is always served, by a replay, `422 idempotency.key-reused` or `409 idempotency.request-in-progress`',
      );
      expect(text).toContain('a sending of the same key still on its way may later create.');
      expect(examples.map((example) => example.value.code)).toContain(
        'organization.keyed-creation-limit-reached',
      );
    }
    expect(prose(keyed.description)).toContain(
      'The check and the reservation of the key are one step, serialized per user, so concurrent requests with fresh keys never take the user past the budget.',
    );
    expect(prose(internalSpec.info.description)).toContain(
      '`429 organization.keyed-creation-limit-reached` (the per-user replay record budget, with `Retry-After`) on with the header',
    );
  });
  it('treats the budget refusal as final only for the first sending of a key', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      'On the first sending of a key, with no earlier sending, it is final for the person: nothing was created.',
    );
    expect(publicText).toContain(
      'On a resend of a pending entry, it is temporary: an earlier sending may still be on its way and create, so the outcome stays unknown, the entry is kept, and the same key is sent again after `Retry-After`, within the deadline. It never proves that nothing was created.',
    );
    expect(publicText).toContain(
      'a wait for `Retry-After` after `429 organization.keyed-creation-limit-reached` on a resend.',
    );
  });

  it('carves the keyed creation route out of the rule that drops headers of a problem', () => {
    const mapping = prose(internalSpec.info.description);
    const gateway = publicSpec.info['x-consumers'].find(
      (consumer) => consumer.repository === 'cadenway-api-gateway',
    );

    expect(mapping).toContain('The internal client does not carry the headers of a problem');
    expect(mapping).toContain(
      "One route is the exception: on `POST /internal/v1/organization-creations`, the gateway's internal client must preserve `Idempotency-Key-Status` and `Retry-After` on problem answers as on the `201`, and pass them on unchanged.",
    );
    expect(mapping).toContain(
      'on this route its internal client keeps `Idempotency-Key-Status` and `Retry-After` of a problem, the exception to "Errors" above.',
    );
    expect(gateway.uses).toContain(
      'keeping both headers of the problem answers of POST /internal/v1/organization-creations as of its 201',
    );
  });

  it('checks before rollout that a recorded refusal and its replay keep the status through the gateway', () => {
    expect(prose(internalSpec.info.description)).toContain(
      'then an integration check that a recorded refusal (for example `409 organization.slug-taken`) and its replay go through the gateway with `Idempotency-Key-Status` intact (`refused`, then `replayed`)',
    );
    expect(prose(create.description)).toContain(
      'verifies that both answers go through the gateway with `Idempotency-Key-Status` intact, `refused` then `replayed`',
    );
  });

  it('gives the remaining delay when a recorded daily-limit refusal is replayed after time has elapsed', () => {
    const rule =
      'Its `Retry-After` is not replayed but recomputed at the replay from the recorded `details.nextAvailableAt` against the clock of organization-service: the seconds remaining, rounded up, at least `1`, so `1` once that instant has passed.';

    for (const operation of [create, keyed]) {
      const limited = operation.responses['429'];

      expect(prose(operation.description)).toContain(rule);
      expect(prose(operation.description)).toContain(
        'A replayed refusal repeats its recorded body unchanged, `details.nextAvailableAt` included, since it is an absolute instant.',
      );
      expect(prose(limited.description)).toContain(
        'On a replay, the body is unchanged and `Retry-After` is recomputed from `details.nextAvailableAt`: the seconds remaining at the replay, rounded up, at least `1`, so `1` once that instant has passed.',
      );
      expect(limited.headers['Retry-After'].schema.minimum).toBe(1);
    }
    expect(prose(internalSpec.info.description)).toContain(
      'It passes on unchanged the `Retry-After` organization-service recomputes on a replayed `429 invitation.daily-limit-reached`.',
    );
  });

  it('keeps the status to the creation among the organization routes', () => {
    const update = publicSpec.paths['/v1/organization'].patch;

    for (const status of Object.keys(update.responses)) {
      expect(keyStatus(update, status), status).toBeUndefined();
    }
  });
});
