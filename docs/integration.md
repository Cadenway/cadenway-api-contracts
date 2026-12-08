# Domain and integration

[Documentation index](README.md) · [Repository instructions](../AGENTS.md)

**Status:** The contract style below is enforced by `pnpm lint:specs` where a rule exists and reviewed otherwise. The contracts are those of identity-service (`openapi/public/auth.yaml`, `openapi/public/api-tokens.yaml`, `openapi/internal/identity-service.yaml`, `asyncapi/identity-service.yaml`), of organization-service (`openapi/public/organizations.yaml`, `openapi/public/members.yaml`, `openapi/internal/organization-service.yaml`, `asyncapi/organization-service.yaml`) and of task-service (`openapi/public/spaces.yaml`, `openapi/public/lists.yaml`, `openapi/public/tasks.yaml`, `openapi/public/access.yaml`, `openapi/public/archives.yaml`, `openapi/public/trash.yaml`, `openapi/internal/task-service.yaml`, `asyncapi/task-service.yaml`, with the shared `components/task.yaml`). The generators are also proven on the documents of `tests/redocly/valid/`.

## What a consumer imports

| Need                                               | Import                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A shared enumeration                               | `import { STATUS_KEYS, type StatusKey } from '@cadenway/contracts'`                                                      |
| The type of a schema of a route                    | `import type { Task, Problem } from '@cadenway/contracts/types/public/tasks'`                                            |
| The validator of a request or a response           | `import { UpdateTaskBody } from '@cadenway/contracts/validators/public/tasks'`                                           |
| An event name, its payload type, its validator     | `import { TASK_UPDATED_V1, taskUpdatedV1Schema, type TaskUpdatedV1 } from '@cadenway/contracts/events/task-service'`     |
| Every event of a service by name                   | `eventSchemas`, `EventPayloads`, `EVENT_NAMES` and `EventName` of the same module                                        |
| The restricted events of a service                 | `RESTRICTED_EVENT_NAMES` and `RestrictedEventName` of the same module, passed as `restrictedEvents` to `MessagingModule` |
| The spec, to generate a client for another service | `@cadenway/contracts/specs/openapi/internal/task-service.yaml`                                                           |

The paths above are examples: each exists once the matching spec does. A service that calls another service generates its client in its own repository, from the shipped spec, with orval and the `fetch` client; the file is self-contained, so no option about references is needed. The Angular applications use `@cadenway/api-client` instead.

## Change sequence

Author the contract in this repository first. After a compatible release of the generated packages, update the producing service, then gateways and listening services, then the webapp. The files and packages are planned until they exist; do not modify generated output by hand.

## Contract Style

Source: `cw-contract-style` ([Claude](../.claude/skills/cw-contract-style/SKILL.md), [Codex](../.codex/skills/cw-contract-style/SKILL.md)).

| Concern            | Rule                                                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fields             | camelCase                                                                                                                                                                                                                         |
| Ids                | strings; tasks use the space prefix (`CAD-482`); every other entity id is a UUID v7                                                                                                                                               |
| Dates              | ISO 8601; dates without time as `YYYY-MM-DD`                                                                                                                                                                                      |
| Lists              | cursor pagination, `limit` ≤ 100                                                                                                                                                                                                  |
| Errors             | `application/problem+json` (RFC 9457): `type`, `title`, `status`, `detail`, `instance`, with the extensions `code` and `details`; `code` stable and documented                                                                    |
| Partial aggregates | `partial: string[]` naming the missing parts                                                                                                                                                                                      |
| Enumerations       | `StatusKey`, `StatusCategory`, `MilestoneStatusKey`, `PriorityKey`, `CancelReason`, `Recurrence`; a response value set that will grow is `x-extensible-enum`, since oasdiff grades a value added to a response `enum` as breaking |
| Shared components  | `components/http.yaml` (problem schema and response, `cursor`, `limit`, `nextCursor`) and `components/events.yaml` (`actor`), referenced by a relative `$ref` and never copied into a spec                                        |

### HTTP API

| Concern                | Rule                                                                                                                                                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec version           | OpenAPI 3.1 or 3.2, without `$dynamicRef` or `components.pathItems`: oasdiff does not resolve them                                                                                                                                                                                 |
| Paths                  | `/v1/...` in `openapi/public/`, `/internal/v1/...` in `openapi/internal/`; resources are plural and kebab-case; the organization is never in the path, it comes from the verified token                                                                                            |
| Verbs                  | a `POST` that creates a resource answers 201 with `Location`; a `POST` action answers 200, 202 or 204 and its spec says so; `PATCH` is a JSON Merge Patch (RFC 7396); `DELETE` answers 204; an action is a sub-resource                                                            |
| Error statuses         | 400, 401, 403, 404, 409, 412, 422, 429, 503 and no other                                                                                                                                                                                                                           |
| Error codes            | `<domain>.<reason>`, each part in kebab-case                                                                                                                                                                                                                                       |
| Problem members        | `type`, `title`, `status` and `code` are required, `detail`, `instance` and `details` declared; every error response uses the one shared schema, through the shared response or a response of the spec that adds examples or headers                                               |
| Cursor                 | opaque; it encodes the sort key, the `id` and a fingerprint of the filters; `limit` defaults to 50; `nextCursor` is `null` on the last page                                                                                                                                        |
| Sort and filters       | `sort=-dueDate`; several values separated by commas; an unknown parameter answers 400                                                                                                                                                                                              |
| Concurrent writes      | each aggregate carries a `version`, returned as `ETag`; `If-Match` is optional, mandatory on long texts; a collection inside an aggregate changes through sub-resources                                                                                                            |
| Idempotency            | `Idempotency-Key` (IETF draft 08): the key sent again with another body answers 422, a request still running 409; the response is replayed for 24 h                                                                                                                                |
| Credentials and scopes | every public operation declares its own `security`: `[]` for none, `sessionCookie: []` for a session, which holds every scope, and `apiToken: [<scope>]` beside it for a personal API token with that scope; scopes `tasks:read`, `tasks:write`, `members:read`, `webhooks:manage` |
| Rate limit             | `RateLimit` and `RateLimit-Policy` response headers (IETF draft 11)                                                                                                                                                                                                                |
| Deprecation            | `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) response headers                                                                                                                                                                                                                  |
| Limits                 | JSON body of 1 MB at most; 10 s budget per public route                                                                                                                                                                                                                            |
| Units                  | UTC instants with `Z`; whole minutes; cents with an ISO 4217 currency; bytes; BCP 47 language tags; IANA time zones                                                                                                                                                                |
| Error reference        | `X-Request-Id` response header, shown by the web application                                                                                                                                                                                                                       |

#### Adding `Idempotency-Key` to an existing route

A key added to a route that already exists is optional, so that clients that do not send it keep
working; requiring it later is a breaking change. The replay holds only if every hop honours the
key, so the rollout follows a deployment barrier, as for `POST /v1/organizations`:

1. The producing service serves a keyed internal route that requires the key (for example
   `POST /internal/v1/organization-creations`). An older release answers `404` there, never a
   fresh write, so rolling the service back is safe: the gateway answers `503` instead.
2. Every gateway instance sends keyed requests to that route and puts `Idempotency-Key-Status`
   (`components/http.yaml`) on the answers of the route, which proves the key was honoured. Its
   CORS policy allows `Idempotency-Key` in the preflight (`Access-Control-Allow-Headers`) and
   exposes `Idempotency-Key-Status` (`Access-Control-Expose-Headers`) to the allowed web origins;
   otherwise the preflight fails, or the script cannot read the header and concludes that the key
   was ignored.
3. A browser at an allowed web origin checks that a cross-origin keyed request passes the
   preflight and that its script reads `Idempotency-Key-Status` on the answer.
4. Only then does the web application send keys.

Rolling the gateway back below step 2 while clients send keys reopens the duplicate window: an
older gateway drops the key and calls the unkeyed route, which stores no replay record, so a retry
through a newer gateway runs the write again. Such a rollback first stops the web application
from sending keys, or is treated as a breaking rollback.

A keyed write stays pending until an answer that carries `Idempotency-Key-Status` resolves it.
That header comes only from the write itself. An answer without it was given before the replay
lookup, by the gateway or identity-service, or never arrived, so it never resolves the write. In
that case:

- after a `401`, the client retries once the person signs in again as the same account;
- after a `429` or a `503`, it retries after `Retry-After`;
- after no answer at all, it retries after a short delay;
- after a `400`, a `403` or any other status, it stops retrying by itself.

With the header:

- `recorded` or `replayed` resolves the write;
- `refused` on `409 idempotency.request-in-progress` or on a `503` means the client retries
  later;
- `refused` on any other status is a final answer of the write.

A client sends a pending write again by itself only with the same key and body, and only when
three conditions hold:

- replay protection is proven: in this session, an answer to a keyed request carried
  `Idempotency-Key-Status`, and no success without it came since;
- the deadline below has not passed;
- the signed-in account is the one that submitted the write.

Otherwise it never sends the write again by itself, since the original may still be running. It
keeps the outcome unknown and shows it to the person. Only an explicit new submission by the
person creates again, with a new key.

Automatic retries also have a deadline, well inside the retention of the replay record. The record
lives 24 hours counted from the commit of the original write, never from an earlier instant. A
client retries a key automatically for at most 1 hour after the first submission of that key, on
its own clock. The margin of at least 23 hours covers the 10-second budget of the original
request, the waits of `409` and `Retry-After`, reloads and clock drift, so a retry never outlives
the record and never runs as a fresh write. Past the deadline, the outcome stays unknown, as
without proof. To survive a reload, the client keeps the following in the session storage of the
tab, and resumes from them, never from a rebuilt body:

- the key;
- the body exactly as sent;
- the instant of the first submission;
- the id of the account that submitted the write.

It never sends the entry while another account is signed in. An explicit sign-out of that account
clears the entry with the account's other session data, and the outcome stays unknown.

### Events

| Concern       | Rule                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec version  | AsyncAPI 3.0.0 exactly: `pnpm generate:events` refuses any other version                                                                                                                                                                                                                                                                                                                                                           |
| Payload       | declares `properties` and `required` itself, without `allOf`; uses the JSON Schema keywords the event generator turns into a validator, which refuses the others                                                                                                                                                                                                                                                                   |
| Compatibility | the AsyncAPI check compares event names, routing and payloads with `main`; incompatible changes, including optional additions to closed schemas, take a new versioned name                                                                                                                                                                                                                                                         |
| `version`     | the version of the aggregate, in every event; a consumer that keeps a copy ignores a version it has already applied, and one that reacts to facts sharing the version of their change (`task.status-changed.v1`, `task.assigned.v1`, and `list.access-changed.v1` beside `list.updated.v1`) deduplicates them on `id`, and one that keeps two copies of an aggregate (its content and who reaches it) keeps one watermark for each |
| `actor`       | `{ type: 'user' \| 'automation' \| 'git' \| 'system', id }`                                                                                                                                                                                                                                                                                                                                                                        |
| Subject       | `evt.<name>`, the address of the channel; `restricted.<name>` for a message marked `x-cadenway-restricted: true`, which carries a secret and is read by notification-service only                                                                                                                                                                                                                                                  |
| Trace         | `traceparent` (W3C Trace Context), in HTTP and in the message headers                                                                                                                                                                                                                                                                                                                                                              |

### Checked by `pnpm lint:specs`

`redocly.yaml` enables the rules in `rules/contracts-redocly.mjs`; the rest is reviewed. The documents of
`tests/redocly/valid/` pass every rule and show the expected shapes.

| Rule                                                                                                      | Checks                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cadenway/openapi-version`, `cadenway/openapi-no-dynamic-ref`, `cadenway/openapi-no-path-items-component` | OpenAPI 3.1 or 3.2 and the two constructs oasdiff does not resolve                                                                                                                                                                                                                      |
| `cadenway/path-prefix-public`, `cadenway/path-prefix-internal`                                            | `/v1/` and `/internal/v1/`, by folder                                                                                                                                                                                                                                                   |
| `cadenway/path-kebab-case`, `cadenway/path-no-organization`                                               | kebab-case segments, camelCase path parameters, no organization parameter                                                                                                                                                                                                               |
| `cadenway/path-plural-collection`                                                                         | warning only: a segment followed by a path parameter ends with `s`                                                                                                                                                                                                                      |
| `cadenway/error-status`, `cadenway/error-problem-json`, `cadenway/problem-schema`                         | the allowed error statuses, the media type and the members of the problem                                                                                                                                                                                                               |
| `cadenway/pagination-no-offset`, `cadenway/pagination-limit`, `cadenway/pagination-cursor`                | no page or offset parameter; `limit` from 1 to 100, 50 by default; `cursor`, `limit` and a nullable `nextCursor` together                                                                                                                                                               |
| `cadenway/security-declared`, `cadenway/security-scopes`                                                  | every public operation declares its own `security`; each requirement names one of `sessionCookie` (no scope) and `apiToken` (known scopes, at least one, beside a session alternative), declared with its expected shape; an `ApiTokenScope` schema enumerates exactly the known scopes |
| `cadenway/asyncapi-version`                                                                               | AsyncAPI 3.0.0                                                                                                                                                                                                                                                                          |
| `cadenway/event-channel-address`, `cadenway/event-name`                                                   | `evt.<name>`, or `restricted.<name>` when every message of the channel is marked restricted, `<name>` being the name of its message; and `<entity>.<fact>.v<n>`                                                                                                                         |
| `cadenway/event-payload`                                                                                  | `id`, `occurredAt`, `organizationId`, `actor`, `version` required; the four actor types; an integer `version`                                                                                                                                                                           |

## Versioning Rules

Source: `cw-versioning-rules` ([Claude](../.claude/skills/cw-versioning-rules/SKILL.md), [Codex](../.codex/skills/cw-versioning-rules/SKILL.md)).

| Change                                                                               | Level                                                                                                 |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| New route, new optional field, new enumeration value consumers can ignore            | minor                                                                                                 |
| New value of a response value set                                                    | minor when the set is `x-extensible-enum`; a value added to a response `enum` is breaking for oasdiff |
| Description, example                                                                 | patch                                                                                                 |
| Removed or renamed field or route, new required input, narrowed type, changed code   | major, after a deprecation in a minor                                                                 |
| Incompatible event payload change, including an optional addition to a closed schema | new versioned event name                                                                              |

## References

[Interactive mockup](https://claude.ai/artifact/KYRM7AnsYLiBLBLKy8i4HE), [integration guide](https://claude.ai/artifact/CpJHVCiFfF9j3KbHQ2S1Et), and [repositories and packages](https://claude.ai/artifact/BPinmYxoF3mbK8w9BMB43N). Use [AGENTS.md](../AGENTS.md) as the local source for ownership and hard limits.
