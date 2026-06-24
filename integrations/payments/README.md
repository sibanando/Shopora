# Payment Gateway Integration (Read-Only Stub)

Phase 1 stub — read-only payment status and eligibility checks. No capture, refund, or void without human approval.

## Purpose

Read payment authorization, settlement, refund eligibility, and dispute state for diagnostics and customer support handoffs.

## Approved (Read-Only)

- Payment status and authorization state
- Settlement status
- Refund eligibility (not execution)
- Dispute/chargeback state
- Payment operation recommendations (draft only)

## Requires Approval

- Capture, void, refund, or reversal (any amount — see `config/approval-policy.yaml`)
- Retrying suspicious transactions
- Changing stored payment methods

## Strictly Prohibited

- Raw cardholder data (PAN, CVV)
- Sensitive financial credentials

## Environment Variables

| Variable | Description |
|----------|-------------|
| `PAYMENT_GATEWAY_API_URL` | Approved gateway API base URL |
| `PAYMENT_GATEWAY_API_KEY` | Read-only or scoped API key (secrets manager in production) |
| `PAYMENT_GATEWAY_MERCHANT_ID` | Merchant/account identifier |

## Policy References

- Tool boundaries: [`config/tool-boundaries.yaml`](../../config/tool-boundaries.yaml) → `payment_gateway`
- Approval thresholds: [`config/approval-policy.yaml`](../../config/approval-policy.yaml)
- Data masking: [`config/data-governance.yaml`](../../config/data-governance.yaml)

## Escalation

Payment issues → `#payments-ops` per [`config/escalation-matrix.yaml`](../../config/escalation-matrix.yaml)
