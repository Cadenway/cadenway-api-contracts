---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add imports from a Trello board JSON export, a Jira CSV export or a generic CSV file
(`openapi/public/imports.yaml`, gap B18): reserve the upload of the file, create an import into a
space, read its analysis, start it with a status, member and column mapping, follow it, cancel it
and download its report. Task-service gains the matching internal routes and storage-service the
import source transfer, read and deletion routes. `task.created.v1` gains the optional `importId`;
an import emits no `task.assigned.v1` and no `comment.created.v1`.
