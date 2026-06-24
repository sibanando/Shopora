# Runbook: Cache Refresh — Safe Layer

| Field | Value |
|-------|-------|
| ID | `cache-refresh-safe-layer` |
| Risk Level | low |
| Environments | production, staging |
| Max Attempts | 2 |
| Rollback Available | Yes |
| Auto-Heal Policy Ref | `config/auto-heal-policy.yaml` → `cache-refresh-safe-layer` |

## Purpose

Perform a non-destructive refresh of an approved cache layer when stale or corrupted cache data is causing read errors or incorrect product/inventory display — without flushing entire cache namespaces.

## Eligibility

All of the following must be true:

- Issue is isolated to cache-served reads (stale product data, inventory mismatch on PDP, CDN edge stale content)
- Origin/database data is confirmed correct via independent read
- Target cache layer is on the approved safe-layer list (e.g., product catalog cache, inventory read cache — not session or cart cache)
- No active deployment or cache migration in progress
- Customer impact is degraded reads, not write failures or checkout block

## Pre-Checks

1. Confirm stale/wrong data via origin API vs cache-served response (sample 3 keys minimum)
2. Verify origin health is OK (database, Shopify API, or approved source)
3. Confirm cache layer is on approved safe-layer list in `config/tool-allowlist.yaml`
4. Check no deployment in progress (last 30 minutes)
5. Record correlation ID, affected cache keys/namespaces, and sample mismatch evidence

## Approved Safe Cache Layers

Configure in environment; examples:

- `product-catalog-v2`
- `inventory-read-cache`
- `category-tree-cache`

**Never refresh without explicit approval:** session cache, cart cache, payment token cache, rate-limit counters.

## Procedure

1. Log audit event with correlation ID and affected keys/namespace
2. Issue targeted cache invalidation for affected keys only (not full namespace flush)
3. Warm cache from origin for invalidated keys if warming endpoint exists
4. Wait for propagation (max 120 seconds for CDN edge, 30 seconds for application cache)
5. Proceed to post-verification

## Max Attempts and Circuit Breaker

- Max attempts per incident: **2**
- If second attempt fails post-verification, escalate — do not retry further
- Circuit breaker: stop if invalidation causes error rate spike > 2x baseline within 5 minutes

## Rollback

Cache refresh is non-destructive. Rollback path:

1. If invalidation causes increased origin load or error spike: stop further invalidation
2. Allow cache to repopulate naturally from origin (no action required in most cases)
3. If warming introduced bad data: invalidate affected keys again after origin fix confirmed
4. Escalate if origin cannot sustain load after cache flush

## Post-Verification

Verify all of the following within 5 minutes:

- [ ] Sample cache keys return correct data matching origin
- [ ] Cache hit rate returns to expected range (not 0% sustained)
- [ ] Origin error rate and latency remain within baseline
- [ ] Customer-facing PDP/inventory pages show correct data (synthetic check if available)
- [ ] No checkout or cart errors introduced

## Escalation Trigger

Escalate to `#platform-oncall` if:

- Post-verification fails after 2 attempts
- Origin error rate or latency degrades after invalidation
- Wrong cache layer was targeted (session/cart/payment)
- Issue affects checkout or payment flows

## Audit Fields

Record: correlation_id, cache_layer, keys_invalidated, attempt_number, origin_vs_cache_evidence, post_verification_result.
