---
'@cadenway/contracts': patch
'@cadenway/api-client': patch
---

Write every contract text in English. The problem `title` of every example, the descriptions,
summaries, mockup quotes and example data of the OpenAPI and AsyncAPI specs are now English, and a
problem `title` is documented as English text: the French copy users see lives only in the web
application's `fr` translation, chosen by the stable `code`. Codes, paths, schemas, enumeration
values and the language rules (French onboarding names and emails for a `fr` tag) are unchanged.
The documented output of the list and audit-log CSV exports now uses English headers and labels,
and the duplicate suffix is ` (copy)`; the producing services follow.
