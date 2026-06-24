#!/usr/bin/env node
/**
 * Shopora local health monitor — polls storefront/API and logs JSONL audit events.
 * Usage: node ops/shopora-health-monitor.js [--once] [--remediate]
 */

import { spawn } from 'node:child_process';
import { mkdir, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const LOG_DIR = join(ROOT, 'ops', 'logs');
const BASE_URL = process.env.SHOPORA_BASE_URL || 'http://localhost:8050';
const POLL_MS = Number(process.env.SHOPORA_POLL_MS) || 60_000;
const FAIL_THRESHOLD = Number(process.env.SHOPORA_FAIL_THRESHOLD) || 3;
const ENV = process.env.SHOPORA_ENV || 'development';

const TARGETS = [
  { name: 'storefront', path: '/' },
  { name: 'api_products', path: '/api/products' },
  { name: 'health', path: '/health.json' },
  { name: 'admin', path: '/admin/' },
];

const state = { failures: {} };

function correlationId() {
  return `shopora-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function probe(target) {
  const url = `${BASE_URL}${target.path}`;
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const latencyMs = Date.now() - started;
    const ok = res.status < 500 && (target.name !== 'health' || res.status < 503);
    return { ok, status: res.status, latencyMs, url };
  } catch (err) {
    return { ok: false, status: 0, latencyMs: Date.now() - started, url, error: err.message };
  }
}

function auditEvent(summary, checks, decision, action) {
  const failed = checks.filter((c) => !c.ok);
  return {
    correlation_id: correlationId(),
    timestamp: new Date().toISOString(),
    request_or_incident_summary: summary,
    systems_involved: ['shopora-frontend', 'shopora-backend', 'shopora-db'],
    environment: ENV === 'local' ? 'development' : ENV,
    risk_level: failed.length ? 'medium' : 'low',
    severity: failed.length >= TARGETS.length ? 'major_outage' : failed.length ? 'degraded' : 'informational',
    checks_performed: checks.map((c) => `${c.name}:${c.ok ? 'pass' : 'fail'}`),
    data_and_signals_used: checks.map((c) => ({ target: c.name, status: c.status, latencyMs: c.latencyMs })),
    confidence: 'high',
    decision,
    action_taken_or_proposed: action,
    auto_healing_applied: decision === 'executed',
    rollback_available: true,
    approval_required: false,
    customer_impact: failed.length ? 'Storefront or API may be unavailable' : 'None',
    current_status: failed.length ? 'degraded' : 'healthy',
    escalation_destination: failed.length ? '#platform-oncall' : 'N/A',
  };
}

async function writeLog(event) {
  await mkdir(LOG_DIR, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const file = join(LOG_DIR, `health-${day}.jsonl`);
  await appendFile(file, `${JSON.stringify(event)}\n`);
}

async function runRemediation() {
  if (!['development', 'staging', 'local'].includes(ENV)) {
    return { executed: false, reason: 'remediation_not_allowed_in_production' };
  }
  return new Promise((resolve) => {
    const child = spawn('docker', ['compose', 'restart', 'backend'], {
      cwd: ROOT,
      stdio: 'inherit',
    });
    child.on('close', (code) => resolve({ executed: code === 0, exitCode: code }));
  });
}

async function pollOnce(remediate) {
  const checks = [];
  for (const target of TARGETS) {
    const result = await probe(target);
    checks.push({ name: target.name, ...result });
  }

  const allOk = checks.every((c) => c.ok);
  const healthCheck = checks.find((c) => c.name === 'health');

  if (allOk) {
    for (const key of Object.keys(state.failures)) state.failures[key] = 0;
    await writeLog(auditEvent('Shopora health check passed', checks, 'executed', 'none'));
    console.log(`[ok] all probes healthy (${healthCheck?.latencyMs}ms health)`);
    return;
  }

  for (const check of checks) {
    if (!check.ok) {
      state.failures[check.name] = (state.failures[check.name] || 0) + 1;
    } else {
      state.failures[check.name] = 0;
    }
  }

  const maxFailures = Math.max(...Object.values(state.failures), 0);
  console.warn(`[warn] probe failures (max consecutive: ${maxFailures})`, checks.filter((c) => !c.ok));

  let decision = 'escalated';
  let action = 'log_only';
  if (maxFailures >= FAIL_THRESHOLD && remediate) {
    console.log('[remediate] triggering shopora-docker-restart runbook (backend only)');
    const outcome = await runRemediation();
    action = outcome.executed ? 'docker compose restart backend' : 'remediation_failed';
    decision = outcome.executed ? 'executed' : 'escalated';
    for (const key of Object.keys(state.failures)) state.failures[key] = 0;
  }

  await writeLog(auditEvent('Shopora health check failed', checks, decision, action));
}

const once = process.argv.includes('--once');
const remediate = process.argv.includes('--remediate');

if (once) {
  await pollOnce(remediate);
} else {
  await pollOnce(remediate);
  setInterval(() => pollOnce(remediate), POLL_MS);
}
