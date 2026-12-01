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
(`403 organization.role-forbidden`), paged like `listLargestAttachmentsInternal` from the largest
to the smallest, without the attachments of tasks the caller cannot read, which the gateway removes
through `getTaskVisibilityInternal` before it answers.
