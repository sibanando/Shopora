# Runbook: Stateless Service Restart

| Field | Value |
|-------|-------|
| ID | `stateless-service-restart` |
| Risk Level | medium |
| Environments | staging (production requires explicit approval override) |
| Max Attempts | 2 |
| Rollback Available | Yes |
| Auto-Heal Policy Ref | `config/auto-heal-policy.yaml` → `stateless-service-restart` |

## Purpose

Restart an approved stateless service component that is stuck, unresponsive, or failing health checks — with zero persistent state loss and health re-validation after restart.

## Eligibility

All of the following must be true:

- Target service is on the approved stateless service list
- Service has no local persistent state (no in-memory session store, no local disk state)
- Health check failures confirmed for >= 3 consecutive checks OR process is stuck (no request processing)
- Load balancer or orchestrator can drain and replace instances safely
- Issue is isolated to this service — not a downstream dependency outage
- Environment is staging per default policy (production restart requires human approval)

## Pre-Checks

1. Confirm service name and instance IDs from approved monitoring
2. Verify service is on approved stateless list (see below)
3. Check downstream dependencies (database, cache, payment API) are healthy
4. Confirm no active deployment or rolling update in progress
5. Verify traffic can be drained (load balancer health check enabled)
6. Record correlation ID, failure symptoms, and health check history

## Approved Stateless Services

Configure per environment; examples:

- `webhook-processor`
- `inventory-sync-worker`
- `search-indexer`
- `email-notification-sender`

**Never restart without explicit approval:** payment processor, order capture service, auth/SSO service, database proxy.

## Procedure

1. Log audit event with correlation ID and service/instance IDs
2. Drain traffic from unhealthy instance(s) via load balancer or orchestrator
3. Wait for in-flight requests to complete (max 60 seconds graceful drain)
4. Restart instance via approved deployment tool (container orchestrator, Kubernetes, serverless concurrency reset, etc.)
5. Wait for health checks to pass (max 120 seconds)
6. Re-enable traffic to restarted instance(s)
7. Proceed to post-verification

## Max Attempts and Circuit Breaker

- Max restart attempts per incident: **2**
- Wait 60 seconds between attempts for health stabilization
- Circuit breaker: escalate if 2 restarts fail to restore health, or if error rate increases after restart

## Rollback

1. If restart causes increased errors: drain restarted instance immediately
2. Roll back to previous healthy instance/task definition if deployment system supports it
3. Scale up additional healthy instances if pool is degraded
4. Do not restart payment, auth, or order capture services — escalate instead
5. Document rollback action in audit log and ServiceNow work note

## Post-Verification

Verify all of the following within 5 minutes:

- [ ] Health checks passing for all instances
- [ ] Error rate at or below pre-incident baseline
- [ ] Latency p95 within acceptable range
- [ ] Queue depth normalizing (if queue consumer)
- [ ] No new alerts for dependent services
- [ ] Synthetic journey check passes if applicable (non-checkout path)

## Escalation Trigger

Escalate to `#platform-oncall` if:

- Restart fails to restore health after 2 attempts
- Error rate or latency worsens after restart
- Service is not on approved stateless list
- Production restart requested without approval
- Suspected dependency outage (database, cache, payment gateway)

## Audit Fields

Record: correlation_id, service_name, instance_ids, attempt_number, drain_duration, health_check_result, post_verification_result, rollback_if_any.
