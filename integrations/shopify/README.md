# Shopify Integration (Read-Only Stub)

Phase 1 stub — documents approved read-only scopes and environment variables. No live API calls until credentials are configured and allowlist is updated.

## Purpose

Read order, product, inventory, and webhook health data from Shopify Admin API for diagnostics and incident response.

## Approved Scopes (Read-Only)

| Scope | Use Case |
|-------|----------|
| `read_orders` | Order status, payment state, fulfillment tracking |
| `read_products` | Product catalog health, PDP content verification |
| `read_inventory` | Stock level checks, inventory sync validation |
| `read_webhooks` | Webhook subscription status, delivery failure diagnosis |

## Not Approved (Phase 1)

- Order mutations (cancel, refund, edit)
- Product/inventory writes
- Webhook subscription changes
- Customer PII export beyond operational minimum

## Environment Variables

Set in `.env` (never commit). See `.env.example` at repo root.

| Variable | Description |
|----------|-------------|
| `SHOPIFY_STORE_DOMAIN` | Store domain (e.g., `your-store.myshopify.com`) |
| `SHOPIFY_ADMIN_API_TOKEN` | Admin API access token with read-only scopes |
| `SHOPIFY_API_VERSION` | API version (e.g., `2024-10`) |

## Health Signals

When wired, use these signals for troubleshooting:

- Order creation rate vs baseline
- Webhook delivery success rate
- Inventory level sync lag
- Checkout error rate (via Shopify analytics or external monitoring)

## Runbook References

- Webhook failures: [`runbooks/webhook-retry-within-policy.md`](../../runbooks/webhook-retry-within-policy.md)
- Cache/inventory display: [`runbooks/cache-refresh-safe-layer.md`](../../runbooks/cache-refresh-safe-layer.md)

## Phase 2 Wiring

1. Create Shopify custom app with read-only scopes listed above
2. Store token in secrets manager; reference via `.env`
3. Add read-only health-check script or MCP tool
4. Update `config/tool-allowlist.yaml` with verified endpoint list

## Escalation

Commerce issues → `#commerce-oncall` per [`config/escalation-matrix.yaml`](../../config/escalation-matrix.yaml)
