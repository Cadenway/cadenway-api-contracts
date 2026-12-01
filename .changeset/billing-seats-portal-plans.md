---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the plan catalog of Organisation › Facturation: `GET /v1/billing/plans` (`listBillingPlans`) for any signed-in session, with its internal route `listBillingPlansInternal` of billing-service. Each plan (`free`, `team`, `enterprise`) carries its availability (`included`, `self-service`, `contact-sales`), its published limits (seats, storage, API calls and automation runs per month, audit log retention; `null` when bought per seat or set by contract), its feature keys and its recurring prices per seat (interval, amount per interval and per month in minor units, currency, tax behavior), read from the active Stripe Prices without their identifiers. `checkoutInterval` names the price Checkout uses. Shared schemas live in `components/billing-plans.yaml`; the growing value sets are extensible enums.
