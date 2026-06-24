# Courier / Shipping Integration (Read-Only Stub)

Phase 1 stub — read shipment status, delays, and reroute eligibility. No reship or address override without approval.

## Purpose

Read shipment tracking, delay events, ETA, proof of delivery, and reroute eligibility for customer updates and ops handoffs.

## Approved (Read-Only)

- Shipment status and tracking events
- Delay notifications and revised ETA (when confirmed by carrier)
- Proof of delivery
- Reroute eligibility checks
- Approved customer delay notifications (low-risk, policy-permitted)
- Recommend compensation, reshipment, or reroute for human review

## Requires Approval

- Reship high-value orders
- Override address validation rules
- Release restricted shipments
- Force delivery outcomes without policy validation

## Environment Variables

| Variable | Description |
|----------|-------------|
| `COURIER_API_URL` | Approved courier/shipping API base URL |
| `COURIER_API_KEY` | Scoped API key (secrets manager in production) |
| `COURIER_ACCOUNT_ID` | Carrier account identifier |

## Policy References

- Tool boundaries: [`config/tool-boundaries.yaml`](../../config/tool-boundaries.yaml) → `courier_shipping`
- Approval thresholds: [`config/approval-policy.yaml`](../../config/approval-policy.yaml)

## Escalation

Shipping exceptions → `#logistics-ops` or `#commerce-oncall` per [`config/escalation-matrix.yaml`](../../config/escalation-matrix.yaml)
