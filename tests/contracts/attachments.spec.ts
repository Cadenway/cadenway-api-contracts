import { describe, expect, it } from 'vitest';

import type {
  AttachmentPage,
  AttachmentUpload,
  LargestAttachmentPage,
  StartAttachmentUpload,
  TaskAttachment,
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
 * Constant visibleItem
 *
 * @description
 * The largest attachment of Atelier Nord, of a task Camille Martin can read, named after the
 * mockup's "Fichiers les plus volumineux" dialog, its size within the 25 MiB attachment limit.
 *
 * @type {TaskAttachment}
 */
const visibleItem: TaskAttachment = {
  id: '019a7004-3b2c-7d4e-8f5a-6b7c8d9e0f21',
  taskKey: 'CAD-482',
  fileName: 'Visite-chantier-Roubaix.mp4',
  contentType: 'video/mp4',
  sizeBytes: 25165824,
  authorUserId: '019a5f3c-9e1f-7b2a-8c3d-4e5f6a7b8c31',
  uploadedAt: '2026-10-21T14:12:00Z',
  version: 1,
};

/**
 * Constant hiddenItem
 *
 * @description
 * The second largest attachment, of a task of a space Camille Martin cannot read, as
 * storage-service lists it.
 *
 * @type {TaskAttachment}
 */
const hiddenItem: TaskAttachment = {
  id: '019a7004-3b2c-7d4e-8f5a-6b7c8d9e0f23',
  taskKey: 'OPS-12',
  fileName: 'Maquette-3D-banque-accueil.blend',
  contentType: 'application/octet-stream',
  sizeBytes: 23068672,
  authorUserId: '019a5f3c-a0b1-7c2d-9e3f-5a6b7c8d9e32',
  uploadedAt: '2026-09-03T16:20:00Z',
  version: 1,
};

/**
 * Constant storagePage
 *
 * @description
 * One page of `listLargestAttachmentsInternal`, with the cursor of storage-service.
 *
 * @type {AttachmentPage}
 */
const storagePage: AttachmentPage = {
  items: [visibleItem, hiddenItem],
  nextCursor: 'storage-cursor-after-OPS-12',
};

/**
 * Constant publicPage
 *
 * @description
 * The same page as the gateway answers it to Camille Martin: every record in its order, the one
 * she cannot read redacted to its size and date, and the cursor sealed by the gateway.
 *
 * @type {LargestAttachmentPage}
 */
const publicPage: LargestAttachmentPage = {
  items: [
    { redacted: false, ...visibleItem },
    { redacted: true, sizeBytes: hiddenItem.sizeBytes, uploadedAt: hiddenItem.uploadedAt },
  ],
  nextCursor: 'gw1.Q2FkZW53YXlTZWFsZWRDdXJzb3JFeGFtcGxl',
};

describe('largest attachments of the organization', () => {
  it('keeps every record of the storage page and redacts those of unreadable tasks', () => {
    expect(ListLargestAttachmentsInternalResponse.parse(storagePage)).toEqual(storagePage);
    expect(ListLargestAttachmentsResponse.parse(publicPage)).toEqual(publicPage);
    expect(publicPage.items).toHaveLength(storagePage.items.length);
    expect(ListLargestAttachmentsResponse.parse({ items: [], nextCursor: null })).toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('rejects a redacted file that carries what identifies it, and needs every member of a visible one', () => {
    const redacted: Record<string, unknown> = {
      redacted: true,
      sizeBytes: hiddenItem.sizeBytes,
      uploadedAt: hiddenItem.uploadedAt,
    };

    for (const member of ['id', 'fileName', 'taskKey', 'authorUserId'] as const) {
      expect(
        ListLargestAttachmentsResponse.safeParse({
          items: [{ ...redacted, [member]: hiddenItem[member] }],
          nextCursor: null,
        }).success,
      ).toBe(false);
    }
    expect(
      ListLargestAttachmentsResponse.safeParse({
        items: [{ ...hiddenItem, redacted: true }],
        nextCursor: null,
      }).success,
    ).toBe(false);
    expect(
      ListLargestAttachmentsResponse.parse({ items: [redacted], nextCursor: null }).items,
    ).toEqual([redacted]);
    expect(
      ListLargestAttachmentsResponse.safeParse({
        items: [{ redacted: false, sizeBytes: 1, uploadedAt: hiddenItem.uploadedAt }],
        nextCursor: null,
      }).success,
    ).toBe(false);
    expect(
      ListLargestAttachmentsResponse.safeParse({ items: [visibleItem], nextCursor: null }).success,
    ).toBe(false);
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
