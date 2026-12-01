// HttpParams lives in a partially compiled package; the JIT compiler lets it load outside Angular.
import '@angular/compiler';

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { HttpParams } from '@angular/common/http';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

// The gateway reads a query array declared `style: form, explode: false` as one comma-separated
// value; Angular's HttpClient would repeat the parameter for each item. These tests load the
// generated services and serialize the parameters they hand to HttpClient as Angular does.

function loadService(file, name, get) {
  const source = readFileSync(file, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { experimentalDecorators: true, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  const require = (dependency) => {
    if (dependency === '@angular/common/http') return { HttpClient: class HttpClient {} };
    if (dependency === '@angular/core')
      return {
        Injectable: () => (target) => target,
        Service: () => (target) => target,
        inject: () => ({ get }),
      };
    throw new Error(`Unexpected dependency ${dependency}`);
  };
  runInNewContext(output, { exports, require });
  return new exports[name]();
}

function sentQuery(get) {
  const [, options] = get.mock.calls[0];
  return new HttpParams({ fromObject: options.params }).toString();
}

describe('generated Angular client query arrays', () => {
  it('sends the audit log categories as one comma-separated value', () => {
    const get = vi.fn();
    const service = loadService(
      'packages/api-client/src/generated/public/organizations/audit-log/audit-log.service.ts',
      'AuditLogService',
      get,
    );

    service.listAuditLog({ category: ['members', 'invitations'], limit: 20 });

    expect(get).toHaveBeenCalledWith('/v1/organization/audit-log', expect.anything());
    expect(sentQuery(get)).toBe('category=members,invitations&limit=20');
  });

  it('sends the member roles of the existing list the same way', () => {
    const get = vi.fn();
    const service = loadService(
      'packages/api-client/src/generated/public/members/members/members.service.ts',
      'MembersService',
      get,
    );

    service.listMembers({ role: ['owner', 'admin'] }, { observe: 'response' });

    expect(sentQuery(get)).toBe('role=owner,admin');
  });

  it('leaves a single value and the parameters without an array untouched', () => {
    const get = vi.fn();
    const service = loadService(
      'packages/api-client/src/generated/public/organizations/audit-log/audit-log.service.ts',
      'AuditLogService',
      get,
    );

    service.exportAuditLog({ category: ['billing'], occurredFrom: '2026-11-01T00:00:00Z' });

    expect(sentQuery(get)).toBe('category=billing&occurredFrom=2026-11-01T00:00:00Z');
  });

  it('sends no parameter for a cleared filter of the member list and of the audit log', () => {
    const membersGet = vi.fn();
    const members = loadService(
      'packages/api-client/src/generated/public/members/members/members.service.ts',
      'MembersService',
      membersGet,
    );
    const auditGet = vi.fn();
    const audit = loadService(
      'packages/api-client/src/generated/public/organizations/audit-log/audit-log.service.ts',
      'AuditLogService',
      auditGet,
    );

    members.listMembers({ role: [], search: 'ines' });
    audit.listAuditLog({ category: [] }, { params: { category: [] } });

    expect(sentQuery(membersGet)).toBe('search=ines');
    expect(sentQuery(auditGet)).toBe('');
  });
});
