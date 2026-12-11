# @cadenway/api-client

## 1.31.0

### Minor Changes

- 052b4b2: Add the desktop application sign-in handoff: `POST /v1/auth/desktop/handoffs` issues a single-use
  code from a browser session for an `S256` PKCE challenge, and
  `POST /v1/auth/desktop/handoffs/redemption` redeems it with its verifier to open a persistent
  session in the desktop window (`422 auth.desktop-handoff-refused` otherwise). identity-service
  gains `POST /internal/v1/sessions/{sessionId}/desktop-handoffs` and
  `POST /internal/v1/auth/desktop-handoffs/redemption`; a desktop session's device reads
  `Cadenway Desktop`. Issuing a code requires a handoff approval bound to the browser session and the
  exact challenge, which the dedicated `POST /v1/auth/desktop/handoffs/approvals` (or its company SSO
  flow under `/approvals/sso`) records and names by its `approvalId`; the re-authentication routes are
  unchanged, so a version that does not know the handoff refuses the approval instead of opening the
  recent-authentication window. The issue names the approval and consumes it, and no other proof
  counts (`403 auth.reauthentication-required` otherwise). Approvals and codes carry the session
  revocation generation and the handoff epoch of the deployment: closing other sessions, a password
  reset, the scheduled deletion of the account and turning two-step verification on end them, and so
  does switching the handoff off. An issue with an unknown outcome is never retried. A redemption
  whose device fingerprint the account has not used lately emits `session.opened-on-new-device.v1`.

## 1.30.0

### Minor Changes

- 612547c: Order the starts of the re-authentication at the company SSO (`POST /v1/auth/reauthentication/sso`
  and `POST /internal/v1/sessions/{sessionId}/reauthentication/sso`). The start accepts an optional
  `attemptSequence` (`SsoReauthenticationStart`, `SsoReauthenticationStartInternal`), which
  identity-service keeps with the flow. While a flow of the session that has not expired was started
  with a higher `attemptSequence`, a start with a lower one answers the new
  `409 auth.sso-reauthentication-superseded` (`SsoReauthenticationSuperseded`) and replaces nothing,
  so a start the browser gave up on but that is applied late cannot replace a newer flow. A start
  without `attemptSequence` behaves as before. The public start now validates a closed object with
  this optional field instead of the strict empty object; `{}` stays valid.

## 1.29.0

### Minor Changes

- 45d7059: Declare `422 auth.sso-reauthentication-failed` on the start of the re-authentication at the
  company SSO (`POST /v1/auth/reauthentication/sso` and
  `POST /internal/v1/sessions/{sessionId}/reauthentication/sso`). identity-service answers it when
  the account still confirms with `sso` or `sso-and-authenticator-app` but every locally eligible
  SAML link failed the authoritative membership check of organization-service, or no longer held
  when checked again: no flow is created, and the client offers to try again later instead of
  starting the SSO again at once. `403 auth.reauthentication-required` with `details.methods` stays
  for an account whose methods changed. The gateway forwards the code and its title; the public route
  uses the new `SsoReauthenticationStartRefused` response, which sets no cookie.

## 1.28.0

### Minor Changes

- b67cb23: Let the request choose the language of the outputs a service writes itself, as the space creation
  and onboarding already do. The list CSV export (`GET /v1/lists/{listId}/tasks/export`, and the
  `language` member of its `QUERY` body) and the audit-log CSV export
  (`GET /v1/organization/audit-log/export`) accept an optional `language` query parameter, and the
  list, task and saved-view duplicates and the bulk `duplicate` action accept an optional `language`
  in their body. Each is a BCP 47 tag: French for `fr` or a tag starting with `fr-`, compared without
  regard to case, English otherwise and without it. The gateway forwards it unchanged to the internal
  routes, which take the same field. This replaces the language of the account for these outputs.
  The duplicate bodies stay closed objects; an empty body keeps the English default.

## 1.27.1

### Patch Changes

- 2eaad3c: Write every contract text in English. The problem `title` of every example, the descriptions,
  summaries, mockup quotes and example data of the OpenAPI and AsyncAPI specs are now English, and a
  problem `title` is documented as English text: the French copy users see lives only in the web
  application's `fr` translation, chosen by the stable `code`. Codes, paths, schemas, enumeration
  values and the language rules (French onboarding names and emails for a `fr` tag) are unchanged.
  The outputs users see that a service writes itself stay localized, like the emails: the list and
  audit-log CSV headers and labels and the duplicate suffix follow the language of the account, the
  onboarding names and the first list follow the `language` of the request. They are English by
  default and French for a `fr` tag; the contract documents the English strings and the French ones
  live in the producing service's own catalog.

## 1.27.0

### Minor Changes

- 6b71e5f: Let accounts of the company SSO only confirm who they are at their SAML identity provider instead of
  with an email code. `403 auth.reauthentication-required` can now list the methods `sso` and
  `sso-and-authenticator-app` for an account without a password or configured social link whose only
  sign-in method is an active SAML link. `POST /v1/auth/reauthentication/sso` starts a SAML
  `AuthnRequest` with `ForceAuthn="true"`, bound to the session, the browser and the re-authentication
  purpose, with a single-use RelayState that expires within 10 minutes. The identity provider returns to
  the existing assertion consumer `POST /v1/auth/sign-in/federated/saml/callback`, which redirects to
  the new re-authentication continuation page; `POST /v1/auth/reauthentication/sso/finish`, with the
  app code for `sso-and-authenticator-app`, opens the 10-minute window of the session. The assertion is
  verified as for a SAML sign-in, and must report an authentication no earlier than the request and
  name the same account; otherwise the finish answers `422 auth.sso-reauthentication-failed`, and a
  missing, used or foreign receipt `422 auth.sso-reauthentication-expired`. identity-service gains
  `POST /internal/v1/sessions/{sessionId}/reauthentication/sso` and its `/finish`, and its callback
  receipts the optional `purpose` (`reauthentication`), which the gateway reads before `intent`.
  identity-service keeps these methods off behind a deployment setting until the gateway and the web
  application that serve them are deployed.

## 1.26.0

### Minor Changes

- b47fbe9: Make the creation of an organization safe to retry: `POST /v1/organizations` accepts an optional
  `Idempotency-Key`, a UUIDv7 scoped to the caller's account. organization-service records the first
  final answer of the key, the original `201` with the same organization or a final refusal, atomically
  with it, and replays it for 24 hours from the commit, so a delayed original never creates after a
  refused retry. A per-account replay record budget bounds fresh keys, as for keyed invitation
  batches: when it is used up, a fresh key answers `429 organization.keyed-creation-limit-reached`
  with `Retry-After`, creating and recording nothing, while keys that already have a record or a
  reservation are always served. Another body answers
  `422 idempotency.key-reused` and a request still running `409 idempotency.request-in-progress`.
  Without a replay record, organization-service accepts a key as a new creation only when its UUIDv7
  timestamp lies between 1 hour before and 5 minutes after its own clock, and answers
  `422 idempotency.key-expired` otherwise, so a retry never runs as a fresh creation after the record
  is purged, whatever the client clock does. organization-service gains the keyed route
  `POST /internal/v1/organization-creations`, which the gateway calls for keyed creations. Every
  answer organization-service gives at or after the replay lookup carries the new
  `Idempotency-Key-Status` header (`recorded`, `replayed` or `refused`), which proves the key was
  honoured; the gateway passes it on, problem answers included, never adds it, turns an internal answer without it into
  `503 upstream.unavailable` with `Retry-After`, and exposes both headers to the allowed web origins
  through CORS. `GET /v1/me` gains the optional `Idempotency-Key-Support` header, which that gateway
  release sets to `organization-creation` and exposes, so that replay protection is proven before the
  first creation of a session. `422 idempotency.key-reused` tells the client that an earlier submission of the key
  created an organization. Clients retry an unknown outcome automatically only with the same
  key, once that proof was seen, as the account that submitted it, and stop after 1 hour as a
  courtesy. Temporary conditions (reauthentication, another account signed in, `Retry-After`) only
  pause sending; terminal ones (no proof, the deadline, `key-expired`, sign-out, a final answer) end
  it. The rollout follows a documented deployment barrier (organization-service, then the gateway,
  then clients sending keys).

### Patch Changes

- aa8b1cc: Define `Retry-After` on a replayed recorded `429 invitation.daily-limit-reached` of a keyed
  organization creation: the body is replayed unchanged, and organization-service recomputes
  `Retry-After` from the recorded `details.nextAvailableAt` against its own clock, the seconds
  remaining, rounded up, at least `1`, so `1` once that instant has passed. The public example of
  `429 organization.keyed-creation-limit-reached` now uses the English title `Too Many Requests`, as
  the keyed invitation batch budget example does.

## 1.25.0

### Minor Changes

- bb02db3: Expose recorded subtask minutes alongside the direct totals in task time entry pages.

## 1.24.0

### Minor Changes

- 13fcd3b: Add a paginated list dependency read for Gantt charts. Each edge contains the keys of its blocker and blocked task when both live endpoints belong to the readable list.

## 1.23.0

### Minor Changes

- 3c39c98: Add the current task estimate to weekly timesheet rows. A null value means no estimate. The field is optional for compatibility with older servers.

## 1.22.0

### Minor Changes

- 1a93e48: Add a verified-email code request and confirmation for federated accounts without a password. Add the combined email and authenticator app method for these accounts when two-step verification is enabled, and a restricted event for email delivery.

## 1.21.0

### Minor Changes

- 6fb0ee4: Expand the icon catalogs for spaces, lists, sprints, saved views and personal status messages. Existing icon keys and defaults still work. Response and event readers can continue accepting icon keys added by later releases.

## 1.20.0

### Minor Changes

- 6c6e7ca: Add GitHub sign-up provider discovery and browser-bound sign-up start operations for the web application and Identity. A verified GitHub callback can create a new account and its provider link using the verified primary email. Existing accounts keep their existing links. The callback and session finish keep the existing response formats.

## 1.19.0

### Minor Changes

- dedbc94: Make English the default language of new accounts and of the content the server creates, French only when the tag, compared without regard to case as BCP 47 requires, is `fr` or starts with `fr-` (`FR-ca` included). `POST /v1/auth/sign-up` (`signUp`, `SignUpRequest`) and the internal `POST /internal/v1/auth/sign-up` (`signUpInternal`) gain an optional `language` (`Language`), the locale of the web application build the person signs up from: it becomes the language of the account (`user.signed-up.v1`) and of the sign-up code email, and a repeated sign-up of an unverified address replaces it. `POST /v1/me/onboarding/finish` (`finishOnboarding`) and `POST /internal/v1/users/{userId}/onboarding/finish` (`finishOnboardingInternal`) gain an optional `language` in `OnboardingFinish` for the names of the preset's lists and example tasks, now documented in English and in French. `POST /v1/spaces` (`createSpace`) and `POST /internal/v1/spaces` (`createSpaceInternal`) gain an optional `language` in `SpaceCreation` for the name of the first list ("First list" or "Première liste"). Status labels are keys shown by each client in its own language and do not depend on it. The gateway forwards `language` unchanged and omits it when absent.
  
  The documented default changes from `fr` to `en`: a client that sends no `language` now gets English where it got French. This is a documented default of an optional input, not a schema change: no field, type, constraint or response changes, every request valid before stays valid, and `pnpm breaking` reports no breaking change. English by default is the product decision (French only for accounts whose language is `fr*`), and Cadenway has no production users yet: the French build of the web application sends `fr` as soon as the gateway forwards the field, so the window in which a French client gets English only affects pre-release environments. No other route creates an account: a federated sign-in needs a provider already linked to an account, and invitations and the invitation link are accepted by a signed-in account. Rollout: identity-service and task-service accept and apply `language` first (`OnboardingFinish` is a closed schema), then the gateway forwards it, then the web application sends its build locale; until that last step, clients that omit `language` get English, which with no production users only affects pre-release environments.

## 1.18.0

### Minor Changes

- 1325e75: Add the sign-in providers linked to an account (gap B8), provider-agnostic over `google`, `github`, `microsoft` and `gitlab`. Public routes in `openapi/public/auth.yaml`, tag `sign-in-providers`: `GET /v1/auth/sign-in-providers` (`listEnabledSignInProviders`, no session, the providers configured in this deployment), `GET /v1/me/sign-in-providers` (`listLinkedSignInProviders`, `{ items: [{ provider, accountLabel, enabled, linkedAt, lastUsedAt }], hasPassword }`), `POST /v1/me/sign-in-providers/linking` (`startSignInProviderLink`, recent authentication, `409 auth.provider-not-enabled` or `auth.provider-already-linked`), `POST /v1/me/sign-in-providers/linking/finish` (`finishSignInProviderLink`, `201` with `Location`, `409 auth.provider-account-linked-elsewhere`, `422 auth.provider-link-expired`, `auth.provider-link-cancelled` or `auth.provider-link-failed`) and `DELETE /v1/me/sign-in-providers/{provider}` (`unlinkSignInProvider`, recent authentication, `404 sign-in-provider.not-found`, `409 auth.last-sign-in-method`). The link reuses the federated flow and its provider callback with a `link` intent and a fixed link continuation page. The enabled providers are for the sign-in screen and the account page; the sign-up screen shows no provider button until a federated registration flow exists. Internal identity-service routes behind them, and the optional `intent` of the federated callback receipt, sent only for link flows (`link`) and without a schema default, so a gateway that predates linking receives sign-in receipts unchanged and reads an absent intent as sign-in. The last-method rule counts a SAML link only while its originating organization membership is active, and fails closed (`503`) when that membership cannot be verified. Rollout: gateway first on every instance (new routes answer `503` until identity serves them), then identity, then the webapp. New events `user.sign-in-provider-linked.v1` and `user.sign-in-provider-unlinked.v1` for the security emails of notification-service (planned). All additions are compatible.

## 1.17.0

### Minor Changes

- e2ed403: Add imports from a Trello board JSON export, a Jira CSV export or a generic CSV file
  (`openapi/public/imports.yaml`, gap B18): reserve the upload of the file, create an import into a
  space, read its analysis, analyze a CSV or Jira file again with other columns, start it with a
  status and member mapping, follow it, cancel it and download its spreadsheet-safe report.
  Task-service gains the matching internal routes and storage-service the import source transfer,
  read and deletion routes. `list.created.v1` and `task.created.v1` gain the optional `importId`;
  an import emits no `task.assigned.v1` and no `comment.created.v1`.

## 1.16.0

### Minor Changes

- 79002ac: Add the last activity of each member, for the column "Activité" of Organisation › Membres. `Member` of `openapi/public/members.yaml` and of `openapi/internal/organization-service.yaml` gains the optional `lastActiveAt` (date-time or `null` for a member without recorded activity), the start of the last five-minute UTC window in which the person made a request to that organization with a session. It is present for the owner and the admins only, like `twoStepVerificationEnabled`, and absent for a member or a personal API token of one; the list stays sorted by name, with no sort or filter by activity, and recording an activity moves neither the `version` nor the `ETag` of the member. `IntrospectionRequest` of `POST /internal/v1/tokens/introspect` gains the optional `recordActivity` (default `false`), which the gateway must set on member activity requests only: session requests to a public route that acts on the current organization, never the routes without an organization (`/v1/auth/…`, `/v1/me…`, `/v1/sessions…`, `PUT /v1/session/organization`, `GET /v1/organizations`, `/v1/invitation-links/…`), `POST /v1/realtime/tickets`, `GET /v1/organization`, `/v1/api-tokens…` or personal API tokens; a new "Member activity" section of the identity-service internal spec lists them. With the marker, identity-service records the five-minute window of the membership in the same transaction as the session's own activity and emits the new event `user.activity-recorded.v1` (`evt.user.activity-recorded.v1`, with `organizationId`, `userId`, `memberId`, `lastActiveAt` and a `version` stream of its own keyed by `memberId`, never compared with the account version) through the outbox, so at most one write and one event per member and organization every 5 minutes, and a window that fails to commit is recorded again by the next marked request. organization-service consumes it, applies it to the still active membership only and keeps the greatest window, with no history. All additions are compatible.

## 1.15.2

### Patch Changes

- b21ea7e: Remove the transitional note on the creation of a personal API token now that the gateway applies the translation (Cadenway/cadenway-api-gateway#73): `createApiToken` in `openapi/public/api-tokens.yaml` and `createApiTokenInternal` in `openapi/internal/identity-service.yaml` no longer say that the gateway answers a removed membership or a scheduled deletion as `503 upstream.failed`; the translation itself (`404 organization.not-found` to `403 organization.not-selected`, `503 organization.unavailable` to `503 upstream.unavailable`) is unchanged. Description only.

## 1.15.1

### Patch Changes

- 288e5af: Declare the answers identity-service already gives on `createApiTokenInternal` (`POST /internal/v1/api-tokens`) since it requires a current membership proof of organization-service: `404 organization.not-found` when the proof confirms no membership of the actor in the organization of the internal token (unknown organization, removed membership, or an organization whose deletion is pending or done), next to the existing `404 session.not-found`, both in the new `ApiTokenSessionOrOrganizationNotFound` response, and `503 organization.unavailable` (`MembershipAuthorityUnavailable`) when organization-service cannot give the proof. The internal and public descriptions of the creation now specify the gateway translation: the internal `404 organization.not-found` (the membership removed, or the deletion of the organization scheduled, between the introspection and the creation) becomes the public `403 organization.not-selected`, already declared by `TokenCreationForbidden`, whose description now covers this case; the internal `503 organization.unavailable` becomes the public `503 upstream.unavailable` of `Unavailable`. The gateway currently answers that `404` as `503 upstream.failed` and adopts the translation after this release. The "Internal token" paragraph of `openapi/internal/identity-service.yaml` now states that the verified address read accepts `billing-service` as well as `organization-service`, each with its own unscoped `system` actor, and how identity-service signs its own calls to organization-service (issuer `identity-service`, `aud` `organization-service`: the membership proofs as the actor `user` of the checked credential with its organization; the account deletion reservations and the export of deleted organizations as its `system` actor without an organization). Its "Deletion of an organization" paragraph is no longer marked as planned.

## 1.15.0

### Minor Changes

- 9ebb468: Add the contract of the deletion of an organization (owner only, 30-day grace period, restore by the owner). Public routes in `openapi/public/organizations.yaml`: `POST /v1/organization/deletion` (`scheduleOrganizationDeletion`, recent authentication, required `Idempotency-Key`, optional `If-Match`, body `{ confirmationName }`, `202 { id, deleteAt }`, `409 organization.deletion-scheduled`, `422 organization.deletion-confirmation-mismatch`), `GET /v1/organization/deletion-impact` (`getOrganizationDeletionImpact`, `{ members, guests, spaces, tasks, storageBytes, partial }`), `GET /v1/me/organization-deletions` (`listOwnedOrganizationDeletions`) and `POST /v1/me/organization-deletions/{deletionId}/cancellation` (`cancelOrganizationDeletion`, `404 organization-deletion.not-found`); `MyOrganization` gains the optional `deletion` (`{ id, deleteAt } | null`) on the owner's entry. Internal routes on organization-service (scheduling, member counts, owned deletions, cancellation and the `GET /internal/v1/deleted-organizations` tombstone export) and task-service (`GET /internal/v1/organizations/current/counts`, `getOrganizationCountsInternal`). New events `organization.deletion-scheduled.v1`, `organization.deletion-cancelled.v1` and `organization.deleted.v1`, the last event of an organization, which consumers keep as a tombstone; the three carry an organization-wide `deletionSequence` that orders the deletion state, the final deletion carries `ownerUserId` and `organization.name` for the last email, which the tombstones of the export carry too; the membership proof of organization-service (`SearchMembership`) gains the optional `apiTokenGeneration` (integer, default 0), incremented by each cancellation, against which identity-service refuses a personal API token stored with a lower generation; the exports for projection rebuilds leave out only the organizations deleted for good; new audit actions `organization.deletion-scheduled` and `organization.deletion-cancelled` with `details.deleteAt`, and the transfer cancellation reason `organization-deletion-scheduled`. Identity, billing, notification and the erasing services are described as planned consumers. All additions are compatible.

## 1.14.0

### Minor Changes

- 9fcd798: Record the monthly quota crossings in the audit log of an organization. The existing action `quota.threshold-reached` (no new action value) now covers the monthly API calls and automation runs from `quota.threshold-reached.v2`, while seats and storage keep coming from `quota.threshold-reached.v1`. `AuditDetails.metric` grows to `seats`, `storage`, `api-calls` and `automation-runs` (`x-extensible-enum`, as `QuotaThresholdMetric` of `asyncapi/billing-service.yaml`), `AuditTarget.id` names the same metrics for a quota target, and `AuditDetails` gains the optional `periodStart` (date-time), the first instant of the UTC calendar month measured, present for `api-calls` and `automation-runs` and absent for seats and storage. `AuditDetails` is an open object whose clients ignore unknown members, so the addition is compatible. The organization-service consumer of `asyncapi/billing-service.yaml` records v2 for the monthly metrics and keeps v1 for seats and storage.

## 1.13.0

### Minor Changes

- a0cfab6: Add threshold alerts for the monthly allowances and their enforcement at 100%.
  
  `quota.threshold-reached.v2` on `evt.quota.threshold-reached.v2`, emitted by billing-service for every confirmed 80% crossing: `{ id, occurredAt, organizationId, actor (system billing-service), version, metric, thresholdPercent, used, limit, periodStart }`. `metric` is an extensible set (`seats`, `storage`, `api-calls`, `automation-runs`; consumers handle later values), `thresholdPercent` an integer from 1 to 100 (80 today), and `periodStart` the first instant of the UTC month for a monthly metric or `null` for seats and storage. A monthly metric crosses against a `limited` allowance only and can cross again each month. `quota.threshold-reached.v1` is unchanged and still published for seats and storage, in the same transaction and with the same `version`, until notification-service and organization-service move to v2; a consumer reading both deduplicates on `organizationId`, `metric` and `version`. The 90% gauge and the 95% banner stay display states.
  
  New internal route `GET /internal/v1/billing/quota-status` (`getBillingQuotaStatusInternal`) for issuers `api-gateway` and `automation-service` with their system actor and the organization claim: `{ period, apiCalls: { exceeded, retryAfterSeconds? }, automationRuns: { exceeded } }`, `exceeded` once the month's counter reaches a `limited` allowance, never for `unlimited` or `contract`. It answers `Cache-Control: private, max-age=60` (callers keep it 30 to 60 seconds) and `503 billing.unavailable` when Billing cannot tell, in which case callers fail open.
  
  New problem code `quota.api-calls-exceeded` (429) on every public operation that accepts a personal API token, declared in the `RateLimited` responses (and `AccessRequestRateLimited`) of `access`, `archives`, `attachments`, `git-links`, `goals`, `intake`, `lists`, `members`, `profile-media`, `reports`, `spaces`, `tasks`, `time` and `trash`, with the shared example `ApiCallsExceeded` of `components/http.yaml`: the gateway refuses token requests once the monthly API call allowance is used up, with `Retry-After` set to the seconds until the next UTC month; session requests are never refused, and refused requests are not counted as API calls. Automation-service skips executions once the monthly automation run allowance is used up: no action, no `automation.executed.v1`, no recent execution entry; it records the reason `quota.automation-runs-exceeded` in its logs and metrics only. A skip is durable: the skip and execution paths share one atomic claim with a lease on the execution key (organization, rule, triggering event) in the store automation-service uses to reuse executions; only the claimant reads the quota status, decides and commits the outcome, a concurrent delivery waits or is redelivered, an expired lease can be re-claimed, and a recorded outcome (executed or skipped) always wins, so a skipped trigger never runs later; no read route exposes it. A pending monthly crossing is confirmed against its own month's counter, even after the rollover. Enforcement is best effort on lower-bound counters: when calls or runs were not counted (lost gateway windows, events still in delivery), Billing may report an allowance as not used up and requests or executions go beyond it, which favours the customer. Overage is not billed.

## 1.12.1

### Patch Changes

- dd5a64a: Describe the bounded backlog of `api-usage.recorded.v1` instead of a fixed cap of 60 pending windows: each api-gateway instance bounds its unacknowledged windows (closed, in flight or failed), keeps the windows whose publication failed up to a bounded backlog, and drops the oldest beyond its bounds with their call count logged. A stopped or crashed instance loses its unacknowledged windows, so `apiCalls.used` of `getBillingUsage` and `getBillingUsageInternal` stays a lower bound. Descriptions only; no schema changes.

## 1.12.0

### Minor Changes

- 236f80f: Add the monthly counters of public API calls and automation runs for the owner: `GET /v1/billing/usage` (`getBillingUsage`, session only, with `If-Organization-Match` and `Cache-Control: private, no-store`) and its internal route `getBillingUsageInternal` of billing-service. The response `BillingUsage` holds `period` (`{ start, end }`, the current calendar month in UTC as `[start, end)`), `apiCalls` and `automationRuns`, each `{ used, allowance, measuredSince }`. `used` is counted from Billing's own records and `measuredSince` is when Billing started consuming the source events of the metric. `allowance` is derived from the current plan, as `{ kind: 'limited', limit }` for a value of the plan catalog, `{ kind: 'unlimited' }` for the Free automation runs, or `{ kind: 'contract' }` on Enterprise, whose allowances the contract sets. A plan change applies its allowance at once and the month's counter continues; these counters never refuse a downgrade, which `billing.usage-exceeds-plan` keeps to seats and storage. An API call is a request to the public API authenticated by a personal API token that passes authentication and the per-minute rate limit, whatever the answer; session requests and requests refused by authentication or the rate limit are not counted. `BillingSubscription` is unchanged, and the `BillingPlanLimits` descriptions now state what a catalog `null` means per plan.
  
  Add `asyncapi/api-gateway.yaml` with `api-usage.recorded.v1` on `evt.api-usage.recorded.v1` (stream `EVENTS`), emitted by api-gateway and consumed by billing-service: each gateway instance aggregates the calls per organization, personal API token and window of at most one minute that never crosses a UTC month boundary, then publishes `{ id, occurredAt, organizationId, actor (system api-gateway), version: 1, apiTokenId, windowStart, windowEnd, calls }` at least once with the JetStream message id equal to `id`; consumers deduplicate by `id`. The count is a lower bound: an instance keeps closed windows in memory until JetStream acknowledges them, holds at most 60 pending windows and drops the oldest beyond that (logging the dropped call count), and loses its pending windows when it stops or crashes, so a broker outage longer than the cap, or a restart during one, understates `apiCalls.used` by those calls. Billing-service becomes an active consumer of `automation.executed.v1`, counted by the UTC month of `occurredAt` once per event `id`. The API token guide points the organization's API call count at `getBillingUsage`.

## 1.11.1

### Patch Changes

- bc7535d: Declare the codes organization-service already answers on the organization administration routes. `createInvitationLink`, `regenerateInvitationLink` and `requestOwnershipTransfer`, with their internal twins, declare `429 rate-limit.exceeded` with `Retry-After` and `details.nextAvailableAt` when the organization made 60 fresh keyed writes of that operation in the last hour; a retry with the key of an earlier write still replays and is never counted. The owner-side ownership transfer routes (`GET`, `POST` and `DELETE /v1/organization/ownership-transfer` and their internal twins) state `404 organization.not-found` for a caller who is not a member, with an example on each internal response.

## 1.11.0

### Minor Changes

- fd35c9a: Add the plan catalog of Organisation › Facturation: `GET /v1/billing/plans` (`listBillingPlans`) for any signed-in session, with its internal route `listBillingPlansInternal` of billing-service. Each plan (`free`, `team`, `enterprise`) carries its availability (`included`, `self-service`, `contact-sales`), its published limits (seats, storage, API calls and automation runs per month, audit log retention; `null` when bought per seat or set by contract), its feature keys and its recurring prices per seat (interval, amount per interval and per month in minor units, currency, tax behavior), read from the active Stripe Prices without their identifiers. `startBillingCheckout` takes an optional `interval` (`month` or `year`) so that the owner picks the monthly or annual price, defaulting to the plan's `defaultCheckoutInterval`, the interval of the configured Checkout price (`409 billing.price-unavailable` without an active price for it). Shared schemas live in `components/billing-plans.yaml`; the growing value sets are extensible enums. Where Organisation › Facturation and the public Tarifs section differ, the catalog keeps the value more favorable to the organization: Free has ten seats and 5,000,000,000 bytes (was five and 2,000,000,000 in the billing descriptions and examples), Team keeps the audit log 365 days and Enterprise without limit (`unlimited-audit-log`), and the feature keys are the union of both screens. The version-zero legacy Free entitlement keeps its former constants; once Organization and Storage accept the new limits, Billing commits a Free snapshot with them at the next entitlement version for every organization on the former Free limits, whether the version-zero baseline or an earlier committed Free snapshot.
  
  Add the subscription details and seat changes of Organisation › Facturation, for the owner: `GET /v1/billing/subscription/details` (`getBillingSubscriptionDetails`) returns the plan, Stripe status, seats (in use, limit, billed quantity), price, billing period, scheduled seat decrease, scheduled plan change, upcoming invoice, payment method summary and billing contact, with the subscription record `version` as `ETag` and `partial` naming the Stripe parts Billing could not read in time. `PUT /v1/billing/subscription/seats` (`updateBillingSeats`) sets the billed quantity of a Team subscription with a required `If-Match` and `Idempotency-Key`, never below one nor the seats in use read from Organization (`409 billing.seats-below-usage`), refused without a paid self-service subscription (`409 billing.seats-not-adjustable`). On Team the seat limit equals the billed quantity. An increase applies at once, prorated to the renewal on the next invoice, and publishes `subscription.changed.v1`. A decrease is scheduled for the renewal: the organization keeps its seats until then without refund, and the new period bills the greater of the requested quantity and the active seats at the renewal (`scheduledSeatChange`). `DELETE /v1/billing/subscription/scheduled-seat-change` (`cancelBillingSeatChange`) or the current quantity cancels it. Internal routes `getBillingSubscriptionDetailsInternal`, `updateBillingSeatsInternal` and `cancelBillingSeatChangeInternal`; shared schemas in `components/billing-subscription.yaml`.
  
  Add the Stripe Billing Portal for the owner: `POST /v1/billing/portal` (`openBillingPortal`) answers `200` with the URL of a new, short-lived portal session, uncached, for the payment method (`flow: payment-method-update`), billing details and past invoices; the portal returns to `returnPath`, a path that Billing appends to its configured web application origin, and its configuration leaves cancellation, plan and quantity changes to Cadenway. An organization without a Stripe customer answers `409 billing.customer-missing`. Internal route `openBillingPortalInternal`.
  
  Add the downgrade of Organisation › Facturation: `PUT /v1/billing/subscription/scheduled-plan-change` (`scheduleBillingPlanChange`, `{ "plan": "free" }`) schedules the return to Free at the end of the billing period with a required `If-Match` and `Idempotency-Key`, refused while usage exceeds the Free limits (`409 billing.usage-exceeds-plan` with the seats and bytes to remove) or without an active Team subscription (`409 billing.plan-change-unavailable`); `DELETE` on the same path (`cancelBillingPlanChange`, with `If-Match` and `Idempotency-Key`) keeps the Team plan. The Team entitlement stays in effect until Stripe cancels the subscription at the renewal, when the existing Free return publishes `subscription.changed.v1`. Upgrades keep using `startBillingCheckout`. Internal routes `scheduleBillingPlanChangeInternal` and `cancelBillingPlanChangeInternal`.
  
  Add the event `subscription.changed.v2` of billing-service, published for every new version of the subscription record with the complete state after the change (`changes`, the list of facts it records, then plan, status, price, billing period, billed seats, entitlement limits and `entitlementVersion`, scheduled seat and plan changes) and the owner as `actor` for a change made in the application; Billing keeps publishing `subscription.changed.v1` unchanged for each entitlement change, since its closed payload cannot take an actor. The audit log gains the actions `subscription.seats-changed`, `subscription.seat-change-scheduled`, `subscription.seat-change-cancelled`, `subscription.plan-change-scheduled` and `subscription.plan-change-cancelled` with `details.seatQuantity` and `details.effectiveAt`, which organization-service records from v2 once it consumes it.
  
  Add the Enterprise sales request ("Contacter l’équipe commerciale"): `POST /v1/billing/sales-requests` (`submitBillingSalesRequest`) for the owner, with a required `Idempotency-Key` and an optional body (`teamSize`, `message`, `contactEmail`, defaulting to the account address), answers `202` with the request id; one request per organization per 7 days, a repeat answering the previous one. Billing records it (`submitBillingSalesRequestInternal`) and publishes the restricted event `sales-request.submitted.v1`, which notification-service e-mails to `SALES_CONTACT_EMAIL`; no CRM and no confirmation e-mail. The event carries the requester's current verified address, which Billing reads with identity-service's `getVerifiedEmailInternal`, now open to the `billing-service` issuer (`409 billing.contact-email-required` without it nor `contactEmail`).

## 1.10.0

### Minor Changes

- 11a297c: Add the audit log of an organization: `GET /v1/organization/audit-log` (`listAuditLog`) and its CSV export `GET /v1/organization/audit-log/export` (`exportAuditLog`), for the owner and the admins, with the internal routes `listAuditLogInternal` and `exportAuditLogInternal` of organization-service. Entries are shared in `components/audit-log.yaml`; organization-service records its own actions and the `subscription.changed.v1` and `quota.threshold-reached.v1` facts of billing-service, keeps them 90 days (2 years on `enterprise`) and receives the client address from the gateway in `X-Forwarded-For`.
  
  Add the reusable invitation link of an organization: `GET`, `POST` and `DELETE /v1/organization/invitation-link` (`getInvitationLink`, `createInvitationLink`, `disableInvitationLink`) and `POST /v1/organization/invitation-link/regenerate` (`regenerateInvitationLink`) for the owner and the admins, then `POST /v1/invitation-links/inspection` (`inspectInvitationLink`, no session) and `POST /v1/invitation-links/acceptance` (`acceptInvitationLink`) for the person who joins at `<web application>/invite/link#token=<token>`, with their internal routes. The link grants `member`, works 1, 7 or 30 days and may be kept to one address domain. Creating and regenerating it require `Idempotency-Key`: a retry replays the original answer and token without rotating again, or answers `409 invitation-link.replay-superseded` once a later change replaced that link. `member.joined.v1` gains the optional `invitationLinkId`; the audit log gains the `invitation-link.*` actions.
  
  Add the transfer of ownership of an organization: `GET`, `POST` and `DELETE /v1/organization/ownership-transfer` (`getOwnershipTransfer`, `requestOwnershipTransfer`, `cancelOwnershipTransfer`) for the owner, the request needing a recent authentication and `Idempotency-Key` (a retry replays the original transfer while it is still pending, else `409 ownership-transfer.replay-superseded`) and taking an optional `If-Match` on the organization, then `GET /v1/me/ownership-transfers` (`listReceivedOwnershipTransfers`) and `POST /v1/me/ownership-transfers/{transferId}/accept` and `/decline` (`acceptOwnershipTransfer`, `declineOwnershipTransfer`) for the proposed admin or member, who has 7 days; on acceptance the previous owner becomes an admin. New events `organization.ownership-transfer-requested.v1`, `organization.ownership-transfer-cancelled.v1` and `organization.ownership-transferred.v1`; the last one carries both membership changes with their membership versions, and `member.role-changed.v1` keeps its invariant that a role never becomes nor stops being `owner`. organization-service enables transfers only once identity-service, task-service and realtime-gateway consume `organization.ownership-transferred.v1`. The request checks the owner role before the recent authentication, which identity-service's new `getRecentAuthenticationInternal` lets the gateway check; the audit log gains the transfer actions, with `details.previousOwnerUserId` so that an account deletion clears `details.previousOwnerName`.
  
  The generated Angular services now send a query array declared `style: form` and `explode: false` as one comma-separated value (`category=members,invitations`) instead of repeating the parameter, which also fixes the `role` filter of `listMembers` and the multi-value task filters of the list and task routes.
  
  Accepting an invitation link or a transfer of ownership refuses an account reserved for deletion, under the same directory lock as the acceptance of an invitation. An empty query array sends no parameter.

## 1.9.1

### Patch Changes

- d78f864: Declare `auth.organization-not-allowed` on `listAccountMembershipsInternal`: a token scoped to an organization is refused, as on the other cross-organization system routes, and the refusal carries `Cache-Control: private, no-store`.

## 1.9.0

### Minor Changes

- 4517cab: Remove one checklist item of a task: `DELETE /v1/tasks/{taskKey}/checklist-items/{checklistItemId}`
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

## 1.8.0

### Minor Changes

- 6859915: Show the status message of a member to the organizations of the account, and relay its changes
  live.
  
  - `GET /v1/members`, `QUERY /v1/members` and `GET /v1/members/{memberId}` carry the optional
    `statusMessage` (`StatusMessage` or `null`, expiry applied at the read) and
    `statusMessageVersion` of each member, with `Cache-Control: private, no-store`. The member `ETag`
    stays the version of the membership.
  - identity-service gains `POST /internal/v1/status-messages/lookup`, callable by the gateway only.
    The gateway calls it after organization-service, with only the accounts of the members that
    organization-service answered, and skips it for an empty page. identity-service answers for the
    given accounts without checking its copy of the memberships, omits unknown accounts, and answers
    `items: []` to an empty list.
  - organization-service gains `GET /internal/v1/users/{userId}/memberships` for realtime-gateway.
  - realtime-gateway consumes identity-service's `user.status-message-changed.v1` (new event name,
    payload type and validator in the realtime-gateway events module). It sends the empty notice
    `user.status-message-changed.v1` to the account's own connections, and
    `member.status-message-changed.v1`, naming only the local membership, to the room of each
    organization of the account, for its owner, admins and members. Both carry the status message
    `version`, and clients read again only for a greater version.

## 1.7.1

### Patch Changes

- bffed44: Export every service, result type and model generated from the public documents. The entry of the
  package is now generated, so models that the public documents share through a component, such as
  `CurrentStatusMessage`, `StatusMessage`, `StatusMessageInput`, `StatusMessageClearAfter`,
  `StatusMessageIcon` and their `*Value` read types, are published like the others. Names already
  exported keep their declarations; no export is removed.

## 1.7.0

### Minor Changes

- 53cf047: Add the personal status message of the current user: the public and internal routes to read, set
  and clear it, with its version as `ETag` and an optional `If-Match` on the save and the clear
  (`412 request.version-mismatch`), the shared status message schemas (a pictogram, one line of at
  most 80 UTF-16 code units and a `clearAfter` choice that identity-service turns into `clearsAt`,
  with the version of the message), and the `user.status-message-changed.v1` event of
  identity-service.

## 1.6.0

### Minor Changes

- 7c0e1d1: Add `429 invitation.keyed-batch-limit-reached` to keyed invitation batches (`inviteMembers`, `inviteMembersInternal` and `inviteMembersKeyedInternal`), with `Retry-After` and `details.nextAvailableAt`, so organization-service can bound the live replay records of each organization.

## 1.5.0

### Minor Changes

- cecf823: Add `POST /internal/v1/invitation-batches` for keyed invitation batches, so a rollback to a release without replay support answers 404 instead of running a keyed retry as a fresh batch.

## 1.4.0

### Minor Changes

- 293668a: Add idempotent invitation batches and an invitation state read.

## 1.3.0

### Minor Changes

- 6d6b3e3: Add the read of a task's Git links: `GET /v1/tasks/{taskKey}/git-links` (`GitLinksService`),
  its integration-service counterpart `GET /internal/v1/tasks/{taskKey}/git-links`, the shared
  `GitLink` and `GitLinkPage` schemas, and the optional `development` part of `TaskDetail`.
  `GitLink` carries optional provider fields from the webhook payloads (title, draft, web
  addresses, repository, source branch, author, checks, review request, line counts, link
  source), absent until integration-service has recorded them. Add the integration-service facts
  `git.pr-reopened.v1` (a closed request reopened) and `git.link-updated.v1` (any other change to
  the link projection, with `changed` member names), both relayed by the realtime gateway as
  `git.links-changed.v1`.

## 1.2.0

### Minor Changes

- b7a0a6f: Document the optional organization precondition and `organization.context-changed` response for organization-scoped operations in access, API tokens, archives, automations, billing, documents, goals, inbox, intake management, lists, members, profile media, realtime, reminders, reports, search, spaces, tasks, and time. Exclude account notification preferences and avatars, cross-organization invitations and organization selection, anonymous intake and public-site operations, authentication, and external webhook receivers. Attachments and current-organization settings were already pinned; the webhook specification contains external receivers only.

## 1.1.0

### Minor Changes

- fc22348: Refuse organization addresses that are first path segments of the web application. Creating an
  organization with such an address, given or derived from its name, or changing to one answers
  `422 organization.slug-reserved` with `details.slug`. An organization keeps a current address that
  became reserved after it was chosen.

## 1.0.0

### Major Changes

- 2b69649: Add safe HTTP QUERY operations for filtered task lists, activity, reports and members. The Angular
  API client now requires Angular 22.3 or newer and uses its native HttpClient.query method.

## 0.32.0

### Minor Changes

- b5615dc: Deprecate support for Angular 22.0 through 22.2. A future major release will require Angular 22.3
  or newer. Upgrade Angular before adopting that release.

## 0.31.0

### Minor Changes

- b33f98e: Allow callers to pin space and board reads to their expected organization. Provide an internal
  task visibility batch for filtering automation run history.

### Patch Changes

- 37a78a6: Document when a confirmed rejection of the first Stripe creation request allows another Checkout
  attempt.

## 0.30.0

### Minor Changes

- b4802f4: Allow callers to pin the expected organization on task, attachment, intake contact, reminder, time, archive, trash, organization settings, and logo operations. Document private reads and distinguish a changed organization from a stale resource version.

## 0.29.0

### Minor Changes

- a47f0cf: Keep onboarding reads private and non-cacheable. Document the optional organization precondition
  for onboarding writes alongside the existing version precondition.

### Patch Changes

- a47f0cf: Document current membership checks for SAML, two-step sign-in, realtime ticket redemption,
  authentication policy mutation and delegated Task actions. Include internal temporary failures
  when authorization cannot be verified. Require Realtime to negotiate source membership support
  before redeeming a SAML session's ticket and document the visibility required to replay a task copy.
- a47f0cf: Document how Checkout recovers an earlier Stripe session and when Gateway rejects a request for CSRF.
- a47f0cf: Document invitation sending limits per account and organization, and the temporary upload quota
  for attachment reservations, including the draft limit per Intake publication. Describe reset
  link invalidation after a password change, acknowledgement of duplicate GitHub delivery digests
  and restrictions on widening visibility for spaces with private-source task templates.
- a47f0cf: Document single-use multipart upload tickets for task attachments, intake files and profile images.
  The reservation response keeps the existing POST method, URL, form fields and expiry. The Storage
  transfer operation consumes a ticket before writing its temporary object.
- a47f0cf: Define an Organization-only Identity operation to verify the current address used to authorize
  received invitations. Document the verification and temporary failure on the invitation routes.

## 0.28.0

### Minor Changes

- 4c49ecb: Document the optional organization precondition for task detail and updates, including a distinct error when the active organization changes. Task detail reads are private and non-cacheable and no longer return HTTP 304. The ETag remains available for conditional writes.

## 0.27.0

### Minor Changes

- 30e80ad: Add the federated browser sign-in contract for Google, GitHub, Microsoft, GitLab and SAML.

## 0.26.0

### Minor Changes

- 4e6dd5f: Add owner-only Team Checkout and invoice history contracts, and a raw signed Stripe webhook relay.

## 0.25.1

### Patch Changes

- fb1bb34: Define internal commands for automatic comments and inbox notifications. Task rechecks current
  rule-author authority and recipient visibility. The comment contract describes moderation of
  rule-authored comments.

## 0.25.0

### Minor Changes

- 9f66bfc: Define public and internal endpoints for support requests and newsletter sign-ups and expose the public Angular client.

## 0.24.0

### Minor Changes

- 393c0f0: Add the public and internal automation rule routes, the recent executions feed, and the `automation.executed.v1` event.
- 393c0f0: Define the internal Git and Automation task actions and expose the verified Git provider on activity actors when available.

## 0.23.0

### Minor Changes

- 7aa888c: Add the public and internal automation rule routes, the recent executions feed, and the `automation.executed.v1` event.

## 0.22.0

### Minor Changes

- cfb8b2f: Add the public and internal automation rule routes, the recent executions feed, and the `automation.executed.v1` event.

## 0.21.0

### Minor Changes

- 8583adf: Document the seat quota conflict for membership increases and the storage quota conflict for verified attachment uploads. Keep the existing problem format and omit usage details from anonymous Intake refusals.

## 0.20.0

### Minor Changes

- b29f638: Add the current organization billing subscription and usage contracts for seats, guests and verified attachments. Define the Billing source projections, the quota threshold event and the Organization authority for notification recipient lookup.

## 0.19.0

### Minor Changes

- fcbc77f: Add the organization-scoped command palette search contract for visible tasks and lists.

## 0.18.1

### Patch Changes

- 93ed57b: Match the public document precondition example and document the existing session transport errors.

## 0.18.0

### Minor Changes

- 4a69c7b: Add the public and internal Document operations, the current Task space access check, and versioned document lifecycle events.

## 0.17.0

### Minor Changes

- 5cde36f: Add signed upload and authorized read contracts for account avatars and organization logos. Define their verified PNG derivatives and versioned owner decisions for publication and abandoned upload cleanup.

## 0.16.0

### Minor Changes

- fb47723: Add private draft uploads to public intake, with additive form and submission fields, internal
  Task and Storage operations, and verified, claimed and released attachment events. Existing
  text-only submissions keep their request and receipt behavior.

## 0.15.0

### Minor Changes

- 9a61cc0: Define single-use realtime ticket issuance and redemption, with a verified task ID for authorized socket room joins.
  Add the Socket.IO receive and presence protocol and the Identity session organization-change fact.

## 0.14.0

### Minor Changes

- 256c417: Add personal inbox, notification preferences and task reminders to the public API and the corresponding notification-service contracts.
  Define the recipient-scoped notification creation and due reminder facts for current-visibility checks before delivery.
  Add the correlated Notification and Task facts for authorizing a deferred delivery.

## 0.13.0

### Minor Changes

- 754145e: Add signed upload and download contracts for task attachments and versioned storage lifecycle facts.

## 0.12.0

### Minor Changes

- a32ecd7: Add quarter-bound goals, key-result mutations and a team dashboard that projects only the caller's visible tasks.
- a32ecd7: Add list intake administration, revocable public forms with anonymous submission and opaque
  receipts, and editor access to the separately stored intake contact address.
- a32ecd7: Add sprint reports with explicit history coverage, list workload, weekly timesheets and list CSV export contracts.
  Define the organization-service name lookup used by the CSV export to render and sort visible assignees.

## 0.11.0

### Minor Changes

- 19d9b96: Add space custom field definitions, list-scoped reads and optional task custom field values.
  Allow saved sheet settings to reference custom columns by their stable field IDs.
- 19d9b96: Add caller-private first-launch wizard and checklist contracts, including idempotent space provisioning and the first-task marker.
- 19d9b96: Add task approval round reads, requests, votes, and withdrawals, plus the request and decision events.
- 19d9b96: Add task time entries with a readable creation location, time summaries and measured status
  durations. Mirror the six routes in the internal task-service API and expose the public client
  and validators.

## 0.10.0

### Minor Changes

- bc42c01: Add task comments, structured mentions, watchers, dependencies, milestones and recurrence; task
  and list duplication, atomic bulk actions, space templates, shared saved views and private
  favorites. Extend task detail and activity, publish the related collaboration facts, and keep
  restore readiness, access snapshots, archive metadata and empty request validation consistent.
  
  Strict validation of empty bodies on already published operations is deferred to the next major release.

## 0.9.0

### Minor Changes

- 4405442: Add the calls of sharing, access requests, archives, the trash and deletions. The new
  `AccessService` has `listSpaceGrants`, `setSpaceGrant`, `removeSpaceGrant`, `listListGrants`,
  `setListGrant` and `removeListGrant`; `AccessRequestsService` has `createAccessRequest`,
  `listAccessRequests`, `approveAccessRequest` and `refuseAccessRequest`; `ArchivesService` has
  `archiveList`, `unarchiveList`, `archiveTask`, `unarchiveTask`, `listArchivedLists` and
  `listArchivedTasks`; `TrashService` has `trashTask`, `listTrash`, `restoreTrashEntry`,
  `purgeTrashEntry` and `emptyTrash`. `SpacesService` gains `deleteSpace` and `ListsService`
  `deleteList`. Each comes with its `…ClientResult` type, and the new models, enumerations and error
  responses are exported (`Grant`, `AccessRole`, `AccessRoleValue`, `AccessRequest`, `TrashEntry`,
  `TrashRestored`, `ArchivedList`, `ArchivedTask`, `ListRef`, `TaskArchivedResponse` and the others).
  `Space`, `TaskList`, `Task`, `ListCreation` and `ListPatch` gain optional members.

## 0.8.0

### Minor Changes

- 14a6209: Add the calls of the task core. The new `SpacesService` has `createSpace`, `listSpaces`, `getSpace`,
  `updateSpace` and `getSpaceOverview`; `ListsService` has `createList`, `listLists`, `getList`,
  `updateList`, `getListCounts` and `listListActivity`; `TasksService` has `createTask`, `getTask`,
  `updateTask`, `assignTask`, `unassignTask`, `addTaskLabel`, `removeTaskLabel`, `getTaskDetail`,
  `listSubtasks`, `createSubtask`, `addChecklistItem`, `updateChecklistItem` and `listLabels`;
  `TaskQueriesService` has `listTasks` and `countTaskGroups`; `TaskActivityService` has
  `listTaskActivity`; `MyTasksService` has `listMyTasks` and `getHome`. Each comes with its
  `…ClientResult` type, and the new models, enumerations and error responses are exported (`Space`,
  `TaskList`, `Task`, `TaskSummary`, `TaskDetail`, `ActivityEntry`, `Home`, `StatusKey`,
  `PriorityKey`, `CancelReason`, `TaskChangeRefusedResponse` and the others).

## 0.7.0

### Minor Changes

- a199c87: Add the calls of two-step verification. The new `TwoStepVerificationService` has
  `getTwoStepVerification`, `disableTwoStepVerification`, `startAuthenticatorAppSetup`,
  `confirmAuthenticatorAppSetup`, `regenerateBackupCodes`, `startSecurityKeyRegistration`,
  `addSecurityKey` and `removeSecurityKey`; `AuthService` gains `inspectSignInChallenge`,
  `answerSignInChallengeWithAuthenticatorApp`, `answerSignInChallengeWithBackupCode`,
  `getSignInChallengeSecurityKeyOptions` and `answerSignInChallengeWithSecurityKey`; the new
  `AuthenticationPolicyService` has `getAuthenticationPolicy` and `updateAuthenticationPolicy`. Each
  comes with its `…ClientResult` type, and the new models and error responses are exported
  (`SignInChallenge`, `TwoStepVerification`, `SecurityKey`, `BackupCodes`, `AuthenticationPolicy`,
  `TwoStepLockedResponse`, `OrganizationChoiceForbiddenResponse` and the others).
  
  `SignInWithPasswordClientResult` and `SignInWithCodeClientResult` widen to
  `SignedInResponse | ChallengeIssuedResponse`: a sign-in of an account with two-step verification
  answers `202` with a challenge, and only a `200` means signed in. `ReauthenticationRequest` takes
  `password` or `code`, both optional. `OpenSession` gains an optional `inactivityTimeoutMinutes` and
  `Member` an optional `twoStepVerificationEnabled`.

## 0.6.0

### Minor Changes

- 64f34f9: Add the account security screens' calls. `AuthService` gains `requestPasswordReset`,
  `inspectPasswordResetLink`, `confirmPasswordReset` and `reauthenticate`; the new `AccountService`
  has `changePassword`, `requestEmailChange`, `confirmEmailChange` and `scheduleAccountDeletion`; the
  new `SessionsService` has `listSessions`, `revokeSession` and `revokeOtherSessions`. Each comes with
  its `…ClientResult` type, and the new models and error responses are exported (`Device`,
  `OpenSession`, `OpenSessionPage`, `RecentAuthentication`, `PasswordResetLink`,
  `RecentAuthenticationForbiddenResponse`, `OrganizationOwnerResponse` and the others). `CurrentUser`
  gains an optional `passwordChangedAt` and `SignedIn` an optional `deletionCancelled`. `EmptyRequest`,
  `SessionWriteForbiddenResponse` and `NextCursor` are now exported from the authentication document,
  the first that generates them, with the same shape.
  
  `ApiTokensService.createApiToken` documents `403 auth.reauthentication-required`, with the new
  `TokenCreationForbiddenResponse`. `InvitationBatchLimitedResponse` and
  `InvitationResendLimitedResponse`, generated since 0.5.0 but missing from the package entry, are
  now exported.

## 0.5.0

### Minor Changes

- 735dbd1: `InvitationsService.inviteMembers` and `InvitationsService.resendInvitation` document their new
  `429` codes, `invitation.daily-limit-reached` (`details.remaining`, `details.nextAvailableAt`) and,
  for the resend, `invitation.resend-throttled` (`details.resendAvailableAt`), each with
  `Retry-After`, beside `rate-limit.exceeded`. New exported types `InvitationBatchLimitedResponse` and
  `InvitationResendLimitedResponse`. Descriptions only elsewhere: the organization `website` accepts
  only `http` and `https` URLs, choosing the current organization again records it as the last choice,
  and removing a member states what happens to their tokens and sessions if they join again.

## 0.4.0

### Minor Changes

- ea80263: Export `OrganizationsService` (create an organization, list those of the caller, read and update
  the current one, choose the current organization of the session), `MembersService`,
  `InvitationsService` (invite, list, resend, revoke, and accept or refuse an invitation addressed to
  the caller) and `ApiTokensService`, with the types of their requests, results and problems, and
  `AuthService.updateCurrentUser` for the profile. `CurrentUser` gains `displayName`, `jobTitle` and
  `timeZone`. The generated enumerations `Role`, `AssignableRole`, `DefaultLanguage`,
  `OrganizationCreationTeamSize`, `OrganizationCreationPrimaryUse`, `ApiTokenScope`,
  `ApiTokenCreationExpiration` and `ProfilePatchLanguage` are exported as constants and types.

## 0.3.0

### Minor Changes

- bdccdc5: Bind the sign-up verification to the password of the sign-up, so that signing up an unverified
  address again with another password can no longer take over the account its owner verifies.
  `POST /v1/auth/sign-up/verification` and `POST /internal/v1/auth/sign-up/verification` take a new
  `SignUpVerification` body with an optional `password`, which the web application always sends:
  once the code is right, a `password` that differs from the one of the latest sign-up, or a missing
  one after the address was signed up more than once, answers the new
  `422 auth.sign-up-replaced` (`SignUpVerificationRefusedResponse`) and the code stops working. This
  deliberately refuses a request that was accepted before, a code without `password` after a repeated
  sign-up, as a security fix: the schema change itself is additive. The API gateway must forward
  `password` and accept `auth.sign-up-replaced` before identity-service requires `password`.
  `POST /v1/auth/sign-in/code/verification` keeps `CodeVerification`. The descriptions of
  `auth.code-throttled` now state that sign-up and sign-in code requests share the per-address
  throttle (30 seconds between two, at most 5 in an hour), and the internal sign-up `name` states its
  trimming rule.

## 0.2.1

### Patch Changes

- d0be0f3: Declare `403 auth.csrf-rejected` on every public auth route that changes state, signed in or not, as
  the gateway checks the `Origin` and `Content-Type` of all of them; sign-in lists it beside
  `auth.email-not-verified`. The bad-request examples show `details.issues[].path` as the dotted string
  the kit emits.

## 0.2.0

### Minor Changes

- 93cf3ae: Export `AuthService`, the Angular client of the public authentication routes
  (`openapi/public/auth.yaml`), with the types of its requests, results and problems. The session
  travels in the `__Host-cw_session` cookie: the application sends its requests with credentials
  (`withCredentials`).

## 0.1.0

### Minor Changes

- bcc464d: Bootstrap both packages as empty shells. `@cadenway/contracts` declares its entry point and the
  `types/`, `validators/` and `events/` subpaths the generators fill; `@cadenway/api-client` is an
  empty Angular library. No route, event or enumeration is published yet.
