---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Remove one checklist item of a task: `DELETE /v1/tasks/{taskKey}/checklist-items/{checklistItemId}`
(`deleteChecklistItem`) and its task-service route, `204` with the task version as `ETag`, an
optional `If-Match` (`412 request.version-mismatch`), `404 checklist-item.not-found` for an id the
task does not have, and `task.updated.v1` with `changed: [checklist]`.
