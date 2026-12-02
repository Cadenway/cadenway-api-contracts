import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { eventSchemas as realtimeEventSchemas } from '../../packages/contracts/src/generated/events/realtime-gateway';
import { eventSchemas as taskEventSchemas } from '../../packages/contracts/src/generated/events/task-service';
import {
  ReleaseImportUploadInternalQueryParams,
  RemapImportColumnsInternalBody,
  ReserveImportUploadInternalResponse,
  StartImportInternalBody,
} from '../../packages/contracts/src/generated/validators/internal/task-service';
import {
  GetImportResponse,
  RemapImportColumnsBody,
  StartImportBody,
} from '../../packages/contracts/src/generated/validators/public/imports';
import { dereference } from '../../scripts/lib/dereference.mjs';
import { eventExamples } from '../../scripts/lib/event-compatibility.mjs';

// The import contract: the creation facts keep the import marker through the generated
// validators, the report cells follow the spreadsheet-safe encoding the spec documents, and the
// start body maps statuses and people only, the columns being analyzed by their own action.

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imports = dereference('openapi/public/imports.yaml', repository);
const components = dereference('components/imports.yaml', repository);
const report = imports.paths['/v1/imports/{importId}/report'].get;

/**
 * Encodes one untrusted report cell as `getImportReport` specifies: control characters other
 * than tab and carriage return removed, a single quote before a formula trigger, the remaining
 * tabs and carriage returns removed, then RFC 4180 quoting.
 */
function encodeCell(raw) {
  const visible = [...raw.slice(0, 255)]
    .filter((character) => {
      const code = character.codePointAt(0);
      const control = code <= 0x1f || (code >= 0x7f && code <= 0x9f);
      return !control || character === '\t' || character === '\r';
    })
    .join('');
  const guarded = /^[=+\-@\t\r]/.test(visible) ? `'${visible}` : visible;
  const flat = guarded.replace(/[\t\r]/g, '');
  return `"${flat.replaceAll('"', '""')}"`;
}

/** Splits one report line into cells, honoring RFC 4180 quotes and the `;` separator. */
function splitLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted && character === '"' && line[index + 1] === '"') {
      cell += '""';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
      cell += character;
    } else if (character === ';' && !quoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += character;
    }
  }
  cells.push(cell);
  return cells;
}

describe('import creation facts', () => {
  const examples = eventExamples(dereference('asyncapi/task-service.yaml', repository)).filter(
    ({ payload }) => Object.hasOwn(payload, 'importId'),
  );

  it.each(['list.created.v1', 'task.created.v1'])('%s keeps importId', (name) => {
    const example = examples.find((candidate) => candidate.name === name);
    expect(example, `${name} has an imported example`).toBeDefined();
    expect(taskEventSchemas[name].parse(example.payload).importId).toBe(example.payload.importId);
  });

  it('task.created.v1 relayed by the realtime gateway keeps importId', () => {
    const { payload } = examples.find(({ name }) => name === 'task.created.v1');
    expect(realtimeEventSchemas['task.created.v1'].parse(payload).importId).toBe(payload.importId);
  });

  it('a manual creation stays valid without importId', () => {
    const { payload } = examples.find(({ name }) => name === 'list.created.v1');
    const { importId: _importId, ...manual } = payload;
    expect(taskEventSchemas['list.created.v1'].parse(manual)).not.toHaveProperty('importId');
  });
});

describe('spreadsheet-safe report cells', () => {
  const cases = report['x-cadenway-cell-encoding-examples'];
  const rows = (name) =>
    report.responses['200'].content['text/csv'].examples[name].value
      .replace(/^﻿/, '')
      .split('\n')
      .filter(Boolean)
      .slice(1)
      .map(splitLine);

  it('documents adversarial inputs', () => {
    expect(cases.length).toBeGreaterThanOrEqual(8);
  });

  it.each(cases)('encodes $output', ({ input, output }) => {
    expect(encodeCell(input)).toBe(output);
  });

  it('writes every documented encoding into the adversarial report', () => {
    const written = rows('adversarial').map(([sourceRef]) => sourceRef);
    for (const { input, output } of cases.filter(({ input }) => !/^[A-Za-z0-9]+$/.test(input))) {
      expect(written, JSON.stringify(input)).toContain(output);
    }
  });

  it.each(['trello', 'adversarial'])('the %s example has five safe cells per row', (name) => {
    for (const cells of rows(name)) {
      expect(cells).toHaveLength(5);
      const [sourceRef] = cells;
      expect(sourceRef).toMatch(/^".*"$/s);
      const text = sourceRef.slice(1, -1).replaceAll('""', '"');
      expect(text).not.toMatch(/^[=+\-@\t\r]/);
      expect(text).not.toMatch(/[\u0000-\u001f\u007f-\u009f]/);
    }
  });
});

describe('write-time checks', () => {
  const schemas = components.components.schemas;

  it('documents the fail-closed outcomes of the write transaction', () => {
    expect(schemas.ImportIssueCode['x-extensible-enum']).toEqual(
      expect.arrayContaining(['status-hidden', 'member-no-longer-eligible']),
    );
    expect(schemas.ImportFailureCode['x-extensible-enum']).toContain('membership-unavailable');
  });

  it('reads a completed import with write-time adjustments', () => {
    const example = schemas.Import.examples[0];
    const issues = [
      {
        sourceRef: 'Abc12345',
        line: null,
        outcome: 'adjusted',
        code: 'member-no-longer-eligible',
        taskKey: 'PRO-4',
      },
      {
        sourceRef: 'KdP0qL2x',
        line: null,
        outcome: 'adjusted',
        code: 'status-hidden',
        taskKey: 'PRO-5',
      },
    ];
    const adjusted = { ...example, result: { ...example.result, adjustedCount: 2, issues } };
    expect(GetImportResponse.parse(adjusted)).toEqual(adjusted);
    const failed = {
      ...example,
      status: 'failed',
      result: null,
      failure: { code: 'membership-unavailable' },
    };
    expect(GetImportResponse.parse(failed)).toEqual(failed);
  });
});

describe('import mapping bodies', () => {
  it.each([
    ['public', RemapImportColumnsBody],
    ['internal', RemapImportColumnsInternalBody],
  ])(
    '%s column action keeps every Jira reading, repeated labels and comments included',
    (_surface, body) => {
      const jira = {
        columnMapping: [
          { index: 0, field: 'list' },
          { index: 1, field: 'name' },
          { index: 2, field: 'sourceId' },
          { index: 3, field: 'reference' },
          { index: 4, field: 'parentSourceId' },
          { index: 5, field: 'status' },
          { index: 6, field: 'statusCategory' },
          { index: 7, field: 'resolution' },
          { index: 8, field: 'assignees' },
          { index: 9, field: 'assigneeName' },
          { index: 10, field: 'labels' },
          { index: 11, field: 'labels' },
          { index: 12, field: 'comment' },
          { index: 13, field: 'comment' },
        ],
      };
      expect(body.parse(jira)).toEqual(jira);
    },
  );

  it('reads the shared import example', () => {
    const example = components.components.schemas.Import.examples[0];
    expect(GetImportResponse.parse(example)).toEqual(example);
  });

  it.each([
    ['public', StartImportBody],
    ['internal', StartImportInternalBody],
  ])('%s start refuses a column mapping', (_surface, body) => {
    expect(
      body.safeParse({ statusMapping: [{ value: 'En cours', status: 'progress' }] }).success,
    ).toBe(true);
    expect(body.safeParse({ columnMapping: [{ index: 0, field: 'name' }] }).success).toBe(false);
  });

  it.each([
    ['public', RemapImportColumnsBody],
    ['internal', RemapImportColumnsInternalBody],
  ])('%s column action needs at least one known field', (_surface, body) => {
    const example = components.components.schemas.ImportColumns.examples[0];
    expect(body.parse(example)).toEqual(example);
    expect(body.safeParse({ columnMapping: [] }).success).toBe(false);
    expect(body.safeParse({ columnMapping: [{ index: 0, field: 'storyPoints' }] }).success).toBe(
      false,
    );
  });
});

describe('upload reservation attempts', () => {
  const reservation = {
    uploadId: '019a7010-4b5c-7d6e-8f7a-9b0c1d2e3f50',
    attemptId: 'Qm7cT2wX9pLr4vNa',
    source: 'trello',
    fileName: 'produit.json',
    contentType: 'application/json',
    sizeBytes: 2457600,
    expiresAt: '2026-11-08T10:15:00Z',
  };

  it('every reservation answer carries the attempt that may release it', () => {
    expect(ReserveImportUploadInternalResponse.parse(reservation)).toEqual(reservation);
    const { attemptId: _attemptId, ...withoutAttempt } = reservation;
    expect(ReserveImportUploadInternalResponse.safeParse(withoutAttempt).success).toBe(false);
  });

  it('a release names the attempt whose signing failed', () => {
    expect(
      ReleaseImportUploadInternalQueryParams.parse({ attemptId: reservation.attemptId }),
    ).toEqual({
      attemptId: reservation.attemptId,
    });
    expect(ReleaseImportUploadInternalQueryParams.safeParse({}).success).toBe(false);
    expect(ReleaseImportUploadInternalQueryParams.safeParse({ attemptId: 'a b' }).success).toBe(
      false,
    );
  });
});
