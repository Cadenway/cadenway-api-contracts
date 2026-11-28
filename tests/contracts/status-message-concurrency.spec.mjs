import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { CreateTaskCommentHeader } from '../../packages/contracts/src/generated/validators/public/tasks';
import {
  ClearStatusMessageInternalHeader,
  SetStatusMessageInternalHeader,
  UpdateUserHeader,
} from '../../packages/contracts/src/generated/validators/internal/identity-service';
import {
  ClearStatusMessageHeader,
  SetStatusMessageHeader,
  UpdateCurrentUserHeader,
} from '../../packages/contracts/src/generated/validators/public/auth';
import { dereference } from '../../scripts/lib/dereference.mjs';

// Pins the optimistic concurrency of the status message on both surfaces: reads and writes answer
// the version as ETag, PUT and DELETE take an optional If-Match and answer 412
// request.version-mismatch on a stale one, and the gateway forwards the header unchanged. Header
// validators match names in any case, as HTTP and Node do, so a lowercase if-match keeps the
// precondition instead of being stripped.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe.each([
  {
    surface: 'public',
    file: 'openapi/public/auth.yaml',
    route: '/v1/me/status-message',
    headers: [SetStatusMessageHeader, ClearStatusMessageHeader],
  },
  {
    surface: 'internal',
    file: 'openapi/internal/identity-service.yaml',
    route: '/internal/v1/users/{userId}/status-message',
    headers: [SetStatusMessageInternalHeader, ClearStatusMessageInternalHeader],
  },
])('$surface status message concurrency', ({ file, route, headers }) => {
  const operations = dereference(file, repository).paths[route];

  it('answers the version as ETag on the read, the save and the clear', () => {
    const read = operations.get.responses['200'];
    const saved = operations.put.responses['200'];
    const cleared = operations.delete.responses['204'];
    for (const response of [read, saved, cleared]) {
      expect(response.headers.ETag.required).toBe(true);
    }
    const example = read.content['application/json'].examples.inAMeeting.value;
    expect(read.headers.ETag.schema.examples).toContain(`"${example.version}"`);
  });

  it('takes an optional If-Match on the save and the clear, and answers 412 on a stale one', () => {
    for (const operation of [operations.put, operations.delete]) {
      const ifMatch = operation.parameters.find(
        (parameter) => parameter.in === 'header' && parameter.name === 'If-Match',
      );
      expect(ifMatch.required).toBe(false);
      const refused = operation.responses['412'].content['application/problem+json'].example;
      expect(refused).toMatchObject({ status: 412, code: 'request.version-mismatch' });
      expect(Number.isInteger(refused.details.version)).toBe(true);
    }
    expect(operations.get.parameters ?? []).not.toContainEqual(
      expect.objectContaining({ name: 'If-Match' }),
    );
  });

  it('accepts an absent If-Match or a quoted version and refuses any other value', () => {
    for (const header of headers) {
      expect(header.safeParse({}).success).toBe(true);
      expect(header.safeParse({ 'If-Match': '"0"' }).success).toBe(true);
      expect(header.safeParse({ 'If-Match': '"4"' }).success).toBe(true);
      for (const value of ['4', 'W/"4"', '"04"', '"-1"', '*', '"4", "5"']) {
        expect(header.safeParse({ 'If-Match': value }).success, value).toBe(false);
      }
    }
  });

  it('keeps the precondition of If-Match sent in any case, and still refuses a malformed one', () => {
    for (const header of headers) {
      for (const name of ['if-match', 'IF-MATCH', 'iF-mAtCh']) {
        expect(header.parse({ [name]: '"4"' }), name).toEqual({ 'If-Match': '"4"' });
        expect(header.safeParse({ [name]: 'W/"4"' }).success, name).toBe(false);
      }
      expect(header.safeParse({ 'If-Match': '"4"', 'if-match': '"5"' }).success).toBe(false);
      expect(header.parse({ 'if-match': '"4"', connection: 'keep-alive' })).toEqual({
        'If-Match': '"4"',
      });
      expect(header.shape['If-Match']).toBeDefined();
    }
  });
});

describe('header validators of other operations', () => {
  it('match header names in any case and keep their shape', () => {
    for (const header of [UpdateCurrentUserHeader, UpdateUserHeader]) {
      expect(header.parse({ 'if-match': '"3"' })).toEqual({ 'If-Match': '"3"' });
      expect(header.parse({})).toEqual({});
      expect(header.shape['If-Match'].safeParse('"3"').success).toBe(true);
    }
    expect(CreateTaskCommentHeader.parse({ 'idempotency-key': 'comment-1' })).toEqual({
      'Idempotency-Key': 'comment-1',
    });
    expect(CreateTaskCommentHeader.safeParse({ 'idempotency-key': '' }).success).toBe(false);
  });
});
