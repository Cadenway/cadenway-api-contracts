---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Remove one checklist item of a task: `DELETE /v1/tasks/{taskKey}/checklist-items/{checklistItemId}`
(`deleteChecklistItem`) and its task-service route, `204` with the task version as `ETag`, an
optional `If-Match` (`412 request.version-mismatch`), `404 checklist-item.not-found` for an id the
task does not have, and `task.updated.v1` with `changed: [checklist]`.

List the largest attachments of the organization for Organization › Quotas: `GET /v1/attachments/largest`
(`listLargestAttachments`), session only, for a current owner or admin
(`403 organization.role-forbidden`), every record of a `listLargestAttachmentsInternal` page from
the largest to the smallest, in `LargestAttachmentPage`. An attachment of a task the caller cannot
read, decided through `getTaskVisibilityInternal`, is a `RedactedLargestAttachment`
(`redacted: true`, its size and upload date only, a closed object whose validator refuses any other
member); a readable one is a `VisibleLargestAttachment`
(`redacted: false` and the attachment metadata). The gateway seals the storage cursor in its own.
Policy: the owners and admins of an organization manage its storage and are authorized to see the
size and upload date of every attachment of the organization, including on tasks they cannot read;
the name, task key, author, id and media type of those files are withheld.

Add the account preferences of Account › Preferences to the current user: `dateFormat`
(`numeric`, `abbreviated`, `iso`), `weekStart` (`monday`, `sunday`, `saturday`), `listDensity`
(`compact`, `standard`, `comfortable`), `reducedMotion` and `singleKeyShortcuts`, in `CurrentUser`
and the internal `User` (extensible values on read, optional until identity-service sends them, a
missing one read as its default `numeric`, `monday`, `standard`, `false` or `true`), optional in
the `PATCH /v1/me` merge patch and its internal route with closed values, under the account version
and its optional `If-Match`. A change of preferences alone does not emit `user.profile-updated.v1`.
