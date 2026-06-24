# Runbook: Webhook Retry Within Policy

| Field | Value |
|-------|-------|
| ID | `webhook-retry-within-policy` |
| Risk Level | medium |
| Environments | production, staging |
| Max Attempts | 3 |
| Rollback Available | Yes |
| Auto-Heal Policy Ref | `config/auto-heal-policy.yaml` → `webhook-retry-within-policy` |

## Purpose

Retry a failed webhook delivery that is within the platform retry policy, with idempotency protection to prevent duplicate side effects.

## Eligibility

All of the following must be true:

- Webhook failure is confirmed via approved monitoring (delivery log, webhook dashboard, or queue dead-letter)
- Failure is transient (timeout, 5xx, connection reset) — not authentication or schema validation failure
- Webhook endpoint and payload are unchanged since original delivery attempt
- Idempotency key or deduplication mechanism is available and verified
- Retry count for this webhook ID is below max attempts (3)
- Issue does not affect checkout, payment capture, or order confirmation flows globally

## Pre-Checks

1. Confirm webhook ID, target URL, and failure timestamp from approved source
2. Verify retry count < 3 for this webhook/event ID
3. Confirm idempotency key exists in payload or consumer supports deduplication
4. Check target endpoint health (optional synthetic ping if approved)
5. Validate environment is production or staging per allowlist
6. Record correlation ID and current error state

## Procedure

1. Log audit event with correlation ID, webhook ID, and failure reason
2. Retrieve original payload from approved dead-letter or webhook log (read-only)
3. Verify idempotency key is present and has not succeeded previously
4. Execute retry via approved webhook replay tool or manual API call
5. Wait for delivery confirmation or timeout (max 60 seconds)
6. If success: proceed to post-verification
7. If failure: increment attempt count; if attempts >= 3, escalate

## Max Attempts and Circuit Breaker

- Max attempts per webhook ID: **3**
- Backoff: 30s, 60s, 120s between attempts
- Circuit breaker: stop and escalate after 3 consecutive failures across any webhook type in 5 minutes (possible systemic issue)

## Rollback

Rollback is inherent — webhook retry is idempotent. If duplicate delivery occurs despite idempotency:

1. Stop further retries immediately
2. Notify commerce on-call with webhook ID and correlation ID
3. Consumer team validates no duplicate side effects via idempotency store
4. No automatic rollback of downstream state; escalate for manual reconciliation if needed

## Post-Verification

Verify all of the following within 5 minutes of successful retry:

- [ ] Webhook delivery status = delivered/success in webhook log
- [ ] Downstream consumer processed event (queue depth normalized, no new DLQ entries)
- [ ] Error rate for webhook endpoint returns to baseline
- [ ] No duplicate order/inventory side effects (spot-check if high-value event)

## Escalation Trigger

Escalate to `#commerce-oncall` if:

- Max attempts exceeded
- Authentication or schema validation failure detected
- Idempotency key missing or duplicate delivery suspected
- Checkout or payment webhook affected
- Post-verification fails

## Audit Fields

Record: correlation_id, webhook_id, attempt_number, failure_reason, retry_outcome, post_verification_result, escalation_if_any.
