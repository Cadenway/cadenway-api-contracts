import { describe, expect, it } from 'vitest';

import type {
  AttachmentPage,
  AttachmentUpload,
  StartAttachmentUpload,
} from '../../packages/contracts/src/generated/types/public/attachments';
import {
  ListLargestAttachmentsInternalQueryParams,
  ListLargestAttachmentsInternalResponse,
  StartTaskAttachmentUploadInternalBody,
  StartTaskAttachmentUploadInternalResponse,
} from '../../packages/contracts/src/generated/validators/internal/storage-service';
import {
  CheckTaskAttachmentAccessInternalQueryParams,
  GetTaskVisibilityInternalBody,
} from '../../packages/contracts/src/generated/validators/internal/task-service';
import {
  ListLargestAttachmentsQueryParams,
  ListLargestAttachmentsResponse,
  StartTaskAttachmentUploadBody,
  StartTaskAttachmentUploadResponse,
} from '../../packages/contracts/src/generated/validators/public/attachments';

describe.each([
  {
    surface: 'public',
    upload: StartTaskAttachmentUploadBody,
    transfer: StartTaskAttachmentUploadResponse,
  },
  {
    surface: 'internal',
    upload: StartTaskAttachmentUploadInternalBody,
    transfer: StartTaskAttachmentUploadInternalResponse,
  },
])(
  '$surface attachment upload validators',
  ({
    upload,
    transfer,
  }: {
    upload: typeof StartTaskAttachmentUploadBody;
    transfer: typeof StartTaskAttachmentUploadResponse;
  }) => {
    it('accepts the declared file and rejects an extra field', () => {
      const file: StartAttachmentUpload = {
        fileName: 'capture-login.png',
        contentType: 'image/png',
        sizeBytes: 184320,
      };

      expect(upload.parse(file)).toEqual(file);
      expect(upload.safeParse({ ...file, authorUserId: null }).success).toBe(false);
    });

    it('counts filename length in Unicode code points', () => {
      const file: StartAttachmentUpload = {
        fileName: '🖼'.repeat(251) + '.png',
        contentType: 'image/png',
        sizeBytes: 1,
      };

      expect(upload.parse(file)).toEqual(file);
      expect(upload.safeParse({ ...file, fileName: '🖼' + file.fileName }).success).toBe(false);
    });

    it('rejects padded dot segments, controls and malformed Unicode', () => {
      for (const fileName of [' . ', ' ..\t', 'preview\u0085.png', '\uD800.png']) {
        expect(upload.safeParse({ fileName, contentType: 'image/png', sizeBytes: 1 }).success).toBe(
          false,
        );
      }
    });

    it('rejects wildcard MIME declarations', () => {
      for (const contentType of ['image/*', '*/png', '*/*']) {
        expect(
          upload.safeParse({ fileName: 'preview.png', contentType, sizeBytes: 1 }).success,
        ).toBe(false);
      }
    });

    it('requires fields for the signed multipart upload', () => {
      const signedPost: AttachmentUpload = {
        id: '019a7003-4d5e-7f6a-8b9c-0d1e2f3a4b01',
        method: 'POST',
        url: 'https://files.example.test/uploads',
        fields: { key: 'pending/example', Policy: 'example' },
        expiresAt: '2026-11-20T15:05:00.000Z',
      };

      expect(transfer.parse(signedPost)).toEqual(signedPost);
      expect(transfer.safeParse({ ...signedPost, fields: {} }).success).toBe(false);
    });
  },
);

describe('internal attachment access mode', () => {
  it('accepts both explicit modes and rejects unknown parameters', () => {
    const validator: typeof CheckTaskAttachmentAccessInternalQueryParams =
      CheckTaskAttachmentAccessInternalQueryParams;

    expect(validator.parse({ mode: 'read' })).toEqual({ mode: 'read' });
    expect(validator.parse({ mode: 'write' })).toEqual({ mode: 'write' });
    expect(validator.safeParse({}).success).toBe(false);
    expect(validator.safeParse({ mode: 'wrong' }).success).toBe(false);
    expect(validator.safeParse({ mode: 'read', unknown: 'example' }).success).toBe(false);
  });
});

/**
 * Constant largestPage
 *
 * @description
 * A page of the largest attachments of Atelier Nord, with file names of the mockup's "Fichiers les
 * plus volumineux" dialog and sizes within the 25 MiB attachment limit.
 *
 * @type {AttachmentPage}
 */
const largestPage: AttachmentPage = {
  items: [
    {
      id: '019a7004-3b2c-7d4e-8f5a-6b7c8d9e0f21',
      taskKey: 'CAD-482',
      fileName: 'Visite-chantier-Roubaix.mp4',
      contentType: 'video/mp4',
      sizeBytes: 25165824,
      authorUserId: '019a5f3c-9e1f-7b2a-8c3d-4e5f6a7b8c31',
      uploadedAt: '2026-10-21T14:12:00Z',
      version: 1,
    },
    {
      id: '019a7004-3b2c-7d4e-8f5a-6b7c8d9e0f22',
      taskKey: 'CAD-490',
      fileName: 'Photos-HD-salon-Maison-Objet.zip',
      contentType: 'application/zip',
      sizeBytes: 19922944,
      authorUserId: null,
      uploadedAt: '2026-09-12T09:40:00Z',
      version: 1,
    },
  ],
  nextCursor: 'eyJzIjoxOTkyMjk0NCwiaWQiOiIwMTlhNzAwNCJ9',
};

describe('largest attachments of the organization', () => {
  it('relays the storage page in the same shape, and a filtered empty page that continues', () => {
    expect(ListLargestAttachmentsInternalResponse.parse(largestPage)).toEqual(largestPage);
    expect(ListLargestAttachmentsResponse.parse(largestPage)).toEqual(largestPage);
    expect(ListLargestAttachmentsResponse.parse({ items: [], nextCursor: 'next' })).toEqual({
      items: [],
      nextCursor: 'next',
    });
  });

  it('pages by the cursor and limit of storage-service, 50 by default and 100 at most', () => {
    for (const query of [
      ListLargestAttachmentsQueryParams,
      ListLargestAttachmentsInternalQueryParams,
    ]) {
      expect(query.parse({})).toEqual({ limit: 50 });
      expect(query.parse({ cursor: 'next', limit: '100' })).toEqual({ cursor: 'next', limit: 100 });
      expect(query.safeParse({ limit: '101' }).success).toBe(false);
    }
  });

  it('checks the distinct task keys of a full page in one visibility decision', () => {
    const taskKeys: string[] = Array.from(
      { length: 100 },
      (_, index) => `CAD-${String(index + 1)}`,
    );

    expect(GetTaskVisibilityInternalBody.parse({ taskKeys })).toEqual({ taskKeys });
    expect(
      GetTaskVisibilityInternalBody.safeParse({ taskKeys: ['CAD-482', 'CAD-482'] }).success,
    ).toBe(false);
  });
});
