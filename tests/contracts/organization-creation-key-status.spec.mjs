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
    for (const status of ['201', '404', '409', '422', '429', '503']) {
      const header = keyStatus(create, status);

      expect(header, status).toBeDefined();
      expect(header.required, status).toBe(false);
      expect(header.schema['x-extensible-enum'], status).toEqual(STATUSES);
    }
  });

  it('keeps the public key optional', () => {
    const key = create.parameters.find((parameter) => parameter.name === 'Idempotency-Key');

    expect(key.in).toBe('header');
    expect(key.required).toBe(false);
  });

  it('always sets the status on the keyed internal route', () => {
    for (const status of ['201', '400', '404', '409', '422', '429']) {
      const header = keyStatus(keyed, status);

      expect(header, status).toBeDefined();
      expect(header.required, status).toBe(true);
      expect(header.schema['x-extensible-enum'], status).toEqual(STATUSES);
    }
  });

  it('never declares the key nor its status on the unkeyed internal route', () => {
    expect(
      (legacy.parameters ?? []).some((parameter) => parameter.name === 'Idempotency-Key'),
    ).toBe(false);
    for (const status of Object.keys(legacy.responses)) {
      expect(keyStatus(legacy, status), status).toBeUndefined();
    }
  });

  it('requires the gateway to let browsers send the key and read its status', () => {
    const gateway = publicSpec.info['x-consumers'].find(
      (consumer) => consumer.repository === 'cadenway-api-gateway',
    );

    expect(create.description).toContain('`Access-Control-Allow-Headers`');
    expect(create.description).toContain('`Access-Control-Expose-Headers`');
    expect(gateway.uses).toContain(
      'Allows Idempotency-Key in the CORS preflight and exposes Idempotency-Key-Status',
    );
  });

  it('bounds automatic retries well inside the retention of the replay record', () => {
    const publicText = prose(create.description);
    const internalText = prose(keyed.description);

    expect(publicText).toContain('**Automatic retry deadline.**');
    expect(publicText).toContain('at most 1 hour after the first submission of that key');
    expect(publicText).toContain('24 hours counted from the commit of the original creation');
    expect(publicText).toContain('margin of at least 23 hours');
    expect(internalText).toContain('24 hours counted from the commit of the original creation');
    expect(internalText).toContain('at most 1 hour after its first submission');
  });

  it('resolves a pending creation only by an answer that carries the status', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain(
      'Only an answer that carries `Idempotency-Key-Status` comes from the creation itself and can resolve it',
    );
    expect(publicText).toContain(
      'It never resolves a pending creation: the outcome stays unknown and the entry is kept.',
    );
    expect(publicText).toContain('once the person has signed in again as the same account');
    expect(publicText).toContain('`400`, `403` or any other status: automatic sending stops');
    expect(publicText).toContain('never carry it, since they say nothing about the creation');
  });

  it('binds a pending creation to the account that submitted it', () => {
    const publicText = prose(create.description);

    expect(publicText).toContain('the `id` of the account that submitted it (`GET /v1/me`)');
    expect(publicText).toContain('the signed-in account is the account of the entry');
    expect(publicText).toContain(
      'An entry is never sent while another account is signed in, even within its deadline.',
    );
    expect(publicText).toContain('An explicit sign-out of its account clears it');
    expect(prose(keyed.description)).toContain('only as the account that submitted it');
  });

  it('keeps the status to the creation among the organization routes', () => {
    const update = publicSpec.paths['/v1/organization'].patch;

    for (const status of Object.keys(update.responses)) {
      expect(keyStatus(update, status), status).toBeUndefined();
    }
  });
});
