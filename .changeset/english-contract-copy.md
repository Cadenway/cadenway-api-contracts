---
'@cadenway/contracts': patch
'@cadenway/api-client': patch
---

Write every contract text in English. The problem `title` of every example, the descriptions,
summaries, mockup quotes and example data of the OpenAPI and AsyncAPI specs are now English, and a
problem `title` is documented as English text: the French copy users see lives only in the web
application's `fr` translation, chosen by the stable `code`. Codes, paths, schemas, enumeration
values and the language rules (French onboarding names and emails for a `fr` tag) are unchanged.
The outputs users see that a service writes itself stay localized, like the emails: the list and
audit-log CSV headers and labels and the duplicate suffix follow the language of the account, the
onboarding names and the first list follow the `language` of the request. They are English by
default and French for a `fr` tag; the contract documents the English strings and the French ones
live in the producing service's own catalog.
