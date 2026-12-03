# Phase 2 Review — Security Containment and Completion Requirements

The reported daily release security containment and isolated Phase 2 implementation are accepted as progress.

Egypt's intended release time remains confirmed as 7 AM Africa/Cairo local time throughout the year.

Phase 2 is not yet approved for production deployment.

## 1. Emergency notification security containment

Approve narrowly scoped emergency protection of the remaining notification senders and related endpoints that currently accept the public app key or otherwise permit unauthorized execution.

Audit the remaining scheduled jobs and their callable endpoints for equivalent authentication and authorization weaknesses.

Apply appropriate protections to confirmed vulnerable endpoints while preserving legitimate scheduled services, authorized server calls and administrative workflows.

Preserve existing schedules, notification preferences, frequency caps, targeting, deep links and delivery behavior.

Do not introduce market-specific notification scheduling as part of this emergency fix.

Verify anonymous, public-key, fake-token, ordinary-user, unauthorized-role, replay and concurrent requests.

Use isolated testing for authenticated attack scenarios.

Do not send real notifications or create synthetic production activity during security testing.

Verify that scheduled publishing and notification jobs continue operating successfully after authentication changes.

Report exact changes, test results and remaining vulnerabilities.

## 2. Complete request idempotency

The credit ledger cannot be deployed while application requests lack reliable operation identifiers.

Implement and test stable request IDs across all applicable credit-consuming and credit-awarding operations.

For Ask VERSA and other applicable operations:

- Generate a unique operation identifier for each intentional new request.
- Preserve the identifier across retries, connection interruptions and applicable app lifecycle events.
- Bind the identifier to the authenticated account, operation type and request payload.
- Reject reuse with a different payload.
- Prevent duplicate charges, duplicate rewards and duplicate AI generation.
- Return the existing result for completed operations.
- Handle pending operations safely.

Do not rely on frontend identifiers alone for security. Server-side validation, transaction locking and unique constraints remain mandatory.

Verify compatibility with existing web and iPhone app versions.

Older clients must not silently bypass credit protections.

## 3. Close the refund loophole

A refunded operation must not subsequently produce an unpaid successful answer.

Define and enforce valid operation state transitions.

A completed request may return its existing result without another charge.

A failed and refunded request must return its recorded failure or require a new authorized operation with the applicable credit rules.

Test concurrent refunds, delayed AI responses, duplicate callbacks, interrupted requests, retries after refunds and stranded reservations.

Preserve the existing policy that insufficient-evidence responses do not consume credits where applicable.

## 4. Historical balance reconciliation

Complete the previously approved historical reconciliation of all 84 existing accounts using authorized read-only access to available production evidence.

Do not copy identifiable production records into the test environment.

Provide a private reconciliation report showing:

- Existing balances.
- Historically supported credit earnings.
- Historically supported spending.
- Known adjustments.
- Missing or incomplete evidence.
- Unexplained differences.
- Proposed opening balances and their provenance.

Where complete historical reconstruction is impossible, explicitly identify the limitation.

Do not fabricate transactions.

Do not automatically reset, confiscate, modify or approve existing balances.

Final opening balances and production cutover require explicit owner approval.

## 5. Credit administration

Preserve existing legitimate administrative credit-management functionality.

Provide the proposed large-adjustment approval policy before production deployment.

Verify adjustment permissions, immutable audit history, reconciliation access and protection against unauthorized direct balance changes.

Confirm that application roles cannot edit or delete historical ledger records.

## 6. Market-local credit settings

Keep market-local credit resets disabled.

The existing secure server-controlled reset remains unchanged until the new ledger and market-local anti-abuse mechanism are fully verified.

Complete the proposed protected administrative control in isolation, or explicitly defer activation and document the dependency.

Verify that country changes, travel, device timezone changes and daylight saving transitions cannot generate duplicate bonuses or unfairly remove legitimate earned credits.

Document the proposed 30-day timezone-change restriction and legitimate correction exceptions.

## 7. Outstanding compatibility checks

Complete or explicitly document the remaining checks:

- Real Ask VERSA AI integration, subject to an approved testing budget.
- Actual live-update delivery in isolated authenticated sessions.
- Existing iPhone app compatibility.
- Request retry behavior on unstable mobile connections.
- Credit balance synchronization.
- Successful completion of newly authenticated scheduled jobs.
- Existing consumer, admin and B2B regression tests.

Provide the previously requested manual iPhone testing checklist and explain how an isolated iPhone build can be tested.

## 8. Phase boundaries

Continue completing Phase 2 in isolation.

Do not deploy the credit ledger or multi-country test copies.

Do not change existing account balances.

Do not activate market-local credit resets.

Do not begin Phase 3 implementation without approval.

Keep Home, Round 4 and Today's Drop unchanged.

Preserve all existing consumer, admin and B2B functionality.

The 1,000-record limitation remains recorded for the appropriate analytics and genuine-intelligence remediation phase.

The only additional production authorization is narrowly scoped emergency containment of confirmed unauthorized notification and scheduled-endpoint access.

Return one consolidated Phase 2 completion report, including all remaining failures, limitations, reconciliation findings, migration readiness and rollback procedures.

Await explicit production cutover approval.