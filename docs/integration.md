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
2. Every gateway instance sends keyed requests to that route and passes on the
   `Idempotency-Key-Status` (`components/http.yaml`) the service sets on its answers, which proves
   the key was honoured. Its internal client keeps that header and `Retry-After` on the problem
   answers of the keyed route as on its success, even where it drops the headers of a problem on
   other routes; a recorded refusal without the header would become a `503` and never resolve. Its
   CORS policy allows `Idempotency-Key` in the preflight (`Access-Control-Allow-Headers`) and
   exposes `Idempotency-Key-Status` and `Retry-After` (`Access-Control-Expose-Headers`) to the
   allowed web origins; otherwise the preflight fails, or the script cannot read the headers and
   concludes that the key was ignored or cannot tell when to send again. The same release adds
   `Idempotency-Key-Support` (`components/http.yaml`), listing the operation (for example
   `organization-creation`), to `GET /v1/me` answers and exposes it, so that a client can prove
   replay protection before its first keyed write. Such a release never writes without replay
   protection: the keyed route either writes once and replays, or answers `404`, which becomes a
   `503` with nothing written.
3. An integration check sends a keyed write that is refused and recorded (for example
   `409 organization.slug-taken`), then the same request again, and verifies that both answers
   go through the gateway with `Idempotency-Key-Status` intact, `refused` then `replayed`.
   Then a browser at an allowed web origin checks that a cross-origin keyed request passes the
   preflight, that its script reads `Idempotency-Key-Status` and `Retry-After` on the answers,
   and that it reads `Idempotency-Key-Support` on `GET /v1/me`.
4. Only then does the web application send keys.

Rolling the gateway back below step 2 while clients send keys reopens the duplicate window: an
older gateway drops the key and calls the unkeyed route, which stores no replay record, so a retry
through a newer gateway runs the write again. Such a rollback first stops the web application
from sending keys, or is treated as a breaking rollback. A `GET /v1/me` answer without the
operation in `Idempotency-Key-Support` withdraws the proof of replay protection for later writes;
an entry already pending keeps following its own rules.

A keyed write stays pending until an answer that carries `Idempotency-Key-Status` resolves it.
Only the producing service sets that header, on the answers it gives at or after the replay
lookup; the gateway passes it on as received and never adds it. An answer without it was given
before the replay lookup, by the gateway, identity-service or the internal token guard and
request validation of the service, or never arrived, so it never resolves the write and the
outcome stays unknown. The gateway turns an internal answer without the header (a `401` or `403`
of the internal guard, a `400` of internal validation, a `5xx`, a timeout) into
`503 upstream.unavailable` with `Retry-After` and without the header; an internal authentication
failure is a fault of the platform and never reaches the client as a `401` or a `403`. Then:

- after a `401`, sending pauses until the person signs in again as the same account;
- after a `429` or a `503`, it pauses until `Retry-After`, which every `503` to a keyed write
  carries; when it is absent anyway, the pause is 30 seconds, doubling on each such answer up
  to 5 minutes, and never past the client deadline;
- after no answer at all, it pauses for a short delay;
- after a `400`, a `403` or any other status, automatic sending stops.

With the header:

- `recorded` or `replayed` resolves the write; `replayed` may carry a recorded final refusal,
  handled as `refused` on the same status;
- `refused` on `409 idempotency.request-in-progress` pauses sending, and the client sends
  again later;
- `refused` on `422 idempotency.key-expired` is not a final answer of the write: the retry
  window of the key has closed, and when an earlier sending got no answer its outcome stays
  unknown. Automatic sending stops;
- `refused` on `429 organization.keyed-creation-limit-reached`, the budget of live records of
  the account, created and recorded nothing for that request. On the first sending of a key, with
  no earlier sending, it is final for the person: nothing was created, and a later attempt is a
  new submission with a new key. On a resend of a pending entry, it is temporary: an earlier
  sending may still arrive and write, so the outcome stays unknown, the entry is kept and the
  same key is sent again after `Retry-After`, within the deadline;
- `refused` on `422 idempotency.key-reused` means a final answer of the key is recorded with
  another body, a write or a refusal, which this answer cannot replay. The client deletes the
  entry, never writes again by itself, and tells the person that an earlier submission may
  already have written;
- `refused` on any other status is a final answer of the write, recorded under the key, so
  nothing was written with this key, now or later.

A final answer is durable under the key. The service records every final answer of a keyed
write, not only a success: its final refusals too, with their status, body and the fingerprint
of the request body, kept as long as a success and replayed with `replayed` to any later request
with the same key and an equivalent body, a delayed original included. Not recorded, since none
is a final answer: `409 idempotency.request-in-progress`, `422 idempotency.key-expired`,
`422 idempotency.key-reused`, the budget refusal below, a `5xx` or a timeout, and any answer
without the header. The record commits atomically with the write or the refusal it records, so a
key has at most one final answer, and an original held on the way and delivered after a refused
retry gets that refusal, replayed, and never runs the write.

A replayed refusal repeats its recorded body unchanged, since an instant such as
`details.nextAvailableAt` is absolute. A time-dependent header is not replayed: the service
recomputes `Retry-After` at the replay from the recorded `details.nextAvailableAt` against its own
clock, the seconds remaining, rounded up, at least `1`, so `1` once that instant has passed. The
gateway passes that header on unchanged.

Since refusals are recorded, fresh keys could leave records without writing anything. The service
therefore bounds them per account, as keyed invitation batches are bounded per organization: at
most a service-defined number of live records plus running requests. The budget is checked, and
the key reserved, in one step, only for a fresh key, one with neither a live record nor a
reservation; a key that has one is always served, by a replay, `422 idempotency.key-reused` or
`409 idempotency.request-in-progress`. When the budget is used up, a fresh key answers
`429 organization.keyed-creation-limit-reached` with `details.nextAvailableAt`, `Retry-After`
and `refused`, writes nothing, records nothing and reserves nothing.

Automatic sending repeats the same key and body. Its conditions are of two kinds:

- temporary conditions keep the entry and only pause sending until they clear: a
  reauthentication pending after a `401`, another account signed in, a wait for `Retry-After` or
  after a `409`, a short delay after no answer, a wait for `Retry-After` after the budget
  refusal on a resend;
- terminal conditions end the entry: replay protection not proven (in this session, either the latest
  `GET /v1/me` answer listed the operation in `Idempotency-Key-Support`, or an answer to a keyed
  request carried `Idempotency-Key-Status`, and no success without it came since; the first way
  lets the first write of a session whose answer is lost be sent again automatically), the
  client deadline passed, `422 idempotency.key-expired`, an explicit sign-out of its account, a
  final answer.

After a terminal condition whose outcome stays unknown, the client never sends the write again
by itself, since the original may still be running. It shows the unknown outcome to the person
and deletes the entry. Only an explicit new submission by the person creates again, with a new
key.

The server bounds the retries, not the client clock. The key is a UUIDv7 whose timestamp `T` is
the instant the client generated it; the route refuses any other value with a `400`. With its
own clock `N`, the service first looks for a replay record and replays it whatever `T` is, then
checks that no request with the key is running, and only then applies the retry window: without
a record, the key runs the write only when `N - 1 hour <= T <= N + 5 minutes`, and answers
`422 idempotency.key-expired`, creating nothing, otherwise. The record lives 24 hours counted
from the commit `C` of the first final answer of the key, never from an earlier instant. Since
that answer was given to a request accepted no earlier than `T - 5 minutes`, a request that runs the write does so at
`N <= T + 1 hour <= C + 1 hour 5 minutes`, well inside that retention, so a retry never runs as a
fresh write after the record is purged, whatever the device clock does.

The client also stops sending a key automatically 1 hour after its first submission, on its own
clock. That deadline is a courtesy, not the safety bound. To survive a reload, the client keeps
the following in the session storage of the tab, and resumes from them, never from a rebuilt
body:

- the key;
- the body exactly as sent;
- the instant of the first submission;
- the id of the account that submitted the write.

While another account is signed in, the entry is kept and never sent. An explicit sign-out of
that account clears the entry with the account's other session data, and the outcome stays
unknown.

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
