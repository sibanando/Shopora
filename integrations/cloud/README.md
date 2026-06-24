# Cloud Integration (Read-Only Stub — Cloud-Agnostic)

Phase 1 stub — documents approved infrastructure health signals using provider-neutral abstractions. Wire the adapter matching your cloud platform in Phase 2.

## Purpose

Read infrastructure health signals for website availability, compute health, queue backlogs, cache status, and observability alarms — without coupling governance to a single cloud vendor.

## Design Principle

Shopora policy and runbooks are **cloud-agnostic**. Provider-specific tools are registered as adapters under `config/cloud-providers.yaml` and referenced from `config/tool-allowlist.yaml` using generic capability names.

## Generic Capabilities (Read-Only)

| Capability | Generic scopes | Use case |
|------------|----------------|----------|
| `cloud_observability` | read_metrics, read_logs, read_alarms | Error rates, latency, alarm state |
| `cloud_messaging` | read_queue_attributes, read_queue_depth | Queue backlog, dead-letter depth |
| `cloud_compute` | read_function_state, read_invocation_metrics | Serverless/container errors, timeouts |
| `cloud_orchestration` | read_service_health | Service running vs desired count |
| `cloud_cache` | read_cache_metrics | Cache hit rate, eviction, latency |

## Not Approved (Phase 1)

- IAM / RBAC policy changes
- DNS or CDN distribution changes
- SSL/TLS certificate modifications
- Direct database writes
- Production compute restarts without runbook match

## Environment Variables

Set in `.env` (never commit). See `.env.example` at repo root.

| Variable | Description |
|----------|-------------|
| `CLOUD_PROVIDER` | Active provider: `aws`, `azure`, `gcp`, or `other` |
| `OBSERVABILITY_API_URL` | Optional unified observability endpoint (Datadog, New Relic, Grafana Cloud, etc.) |
| `OBSERVABILITY_API_KEY` | Token for unified observability (store in secrets manager in production) |

Provider-specific variables are documented in `config/cloud-providers.yaml`. Enable only the block matching `CLOUD_PROVIDER`.

## Health Signals (Provider-Neutral)

When wired, monitor these signals regardless of cloud:

- Load balancer / API gateway 4xx and 5xx rates
- Compute error count and duration p95
- Message queue age of oldest message and DLQ depth
- Active alarm count
- Orchestrated service running vs desired replicas
- Cache hit rate and origin fallback rate

## Provider Adapters (Examples)

Configure in `config/cloud-providers.yaml`:

| Provider | Observability | Messaging | Compute | Orchestration |
|----------|---------------|-----------|---------|---------------|
| AWS | CloudWatch | SQS | Lambda | ECS/EKS |
| Azure | Azure Monitor / App Insights | Service Bus | Functions | Container Apps / AKS |
| GCP | Cloud Monitoring | Pub/Sub | Cloud Functions | Cloud Run / GKE |

Add your provider adapter there; do not hardcode vendor APIs in runbooks or policy files.

## Runbook References

- Queue consumer stuck: [`runbooks/stateless-service-restart.md`](../../runbooks/stateless-service-restart.md)
- Cache layer refresh: [`runbooks/cache-refresh-safe-layer.md`](../../runbooks/cache-refresh-safe-layer.md)

## Phase 2 Wiring

1. Set `CLOUD_PROVIDER` in `.env`
2. Enable the matching adapter in `config/cloud-providers.yaml`
3. Register concrete tool endpoints in `config/tool-allowlist.yaml` under generic capability names
4. Add read-only health-check scripts under `integrations/cloud/scripts/` (optional)
5. Validate post-action verification signals against provider-neutral checklist in runbooks

## Escalation

Infrastructure issues → `#platform-oncall` per [`config/escalation-matrix.yaml`](../../config/escalation-matrix.yaml)
