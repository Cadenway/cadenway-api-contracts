---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add imports from a Trello board JSON export, a Jira CSV export or a generic CSV file
(`openapi/public/imports.yaml`, gap B18): reserve the upload of the file, create an import into a
space, read its analysis, analyze a CSV or Jira file again with other columns, start it with a
status and member mapping, follow it, cancel it and download its spreadsheet-safe report.
Task-service gains the matching internal routes and storage-service the import source transfer,
read and deletion routes. `list.created.v1` and `task.created.v1` gain the optional `importId`;
an import emits no `task.assigned.v1` and no `comment.created.v1`.
