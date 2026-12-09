---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Let the request choose the language of the outputs a service writes itself, as the space creation
and onboarding already do. The list CSV export (`GET /v1/lists/{listId}/tasks/export`, and the
`language` member of its `QUERY` body) and the audit-log CSV export
(`GET /v1/organization/audit-log/export`) accept an optional `language` query parameter, and the
list, task and saved-view duplicates and the bulk `duplicate` action accept an optional `language`
in their body. Each is a BCP 47 tag: French for `fr` or a tag starting with `fr-`, compared without
regard to case, English otherwise and without it. The gateway forwards it unchanged to the internal
routes, which take the same field. This replaces the language of the account for these outputs.
The duplicate bodies stay closed objects; an empty body keeps the English default.
