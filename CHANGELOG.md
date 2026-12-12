# Changelog

All notable changes to this repository are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- fortune-web-v2 test suite repaired and fully green (96 passed / 7 skipped /
  0 failed in a single `pytest tests/` run; CI now runs the whole suite
  instead of the previously passing subset): `_validate_question()` no
  longer calls `jsonify()` outside a request context; `init_db()` now
  creates the `login_attempts` table (lockout helpers also create it
  defensively); `mock_confirm` now rejects calls in real payment mode
  (previously any logged-in user could self-activate a subscription);
  tests updated for the Phase 5 password policy and the Phase 8 Alipay
  default provider; `tests/conftest.py` restores module globals between
  tests so single-process and per-file runs agree. Hardcoded server IP,
  Windows-only paths, and stale README/CI notes were cleaned up.

- Second hardening pass (2026-12-12): JWT secret now fails closed
  (public placeholder rejected at startup, unset gets an ephemeral
  per-process secret with a loud warning); `/api/v2/analytics/dashboard`
  requires a logged-in administrator (was unauthenticated, and its
  aggregation crashed on a missing row factory — fixed); user and
  reading data unified into one `TAIXUAN_DB_PATH` file (app no longer
  forces `logs/readings.db`), `readings.user_id` guaranteed by
  `init_db()` on new and legacy tables; payment_orders table records
  every checkout so the Alipay webhook activates subscriptions by
  order lookup instead of guessing plan/user from notification fields
  (unknown orders rejected); rate limiting counts in the database so
  multi-worker deployments share one limit. Python dependencies
  upgraded (flask 3.1.3, requests 2.34.2, gunicorn 26.2.0,
  pyyaml 6.0.3, pytest 9.2.0) with the full suite green (110 passed,
  7 skipped). Node production runtime documented as-is:
  `fortune-web-v2/node/` is what serves wanxiangapp.xyz and its ECS
  deploy pulls that path — do not rename it; Flask/Python in the same
  directory is the CI-tested repo mainline pending a cutover decision.
  Benchmarks downgraded to dated historical records with a re-run
  protocol in `benchmarks/README.md` (not re-run: no live keys).

- Workspace template extracted (`workspace-template/`): sanitized
  AGENT/RULE/WORKFLOW/MEMORY/USER templates with placeholders only (no
  personal data), plus `scripts/check_workspace.py` — a stdlib health
  check (required files present, no plaintext secret-shaped strings,
  non-empty files; exit 0/1/2) with tests proving both directions
  (clean copy passes, planted secret/missing file/real PEM block fail,
  PEM-header discussion in prose does not false-positive).
- Fortune parity documented (`fortune-web-v2/PARITY.md`, verified
  2026-12-12): Flask (35 routes) vs Node production (split chart APIs,
  quota system, payments closed by default) differ in paths, data
  model, and features; cutover blockers listed. Node pure engines
  (ganzhi/shishen) gained their first tests (`node --test`, stdlib
  runner, also wired into CI alongside the template tests).

- Third pass (2026-12-12, eleven items): /healthz and /api/v2/version
  report deploy-injected GIT_SHA/BUILD_TIME/APP_VERSION instead of a
  hardcoded 2026-07 build identity; client-facing error details are
  withheld unless FLASK_DEBUG=1 (8 sites); all SQLite connections use
  WAL + busy_timeout; rate-limit test uses a unique IP per run now
  that counters persist in DB. Repo root dogfoods the template health
  check (`scripts/check_workspace.py`, also in CI). One-time v1.2.1
  deploy scripts archived to fortune-web-v2/archive/ (they pull from
  the old repo — do not run). Dependabot groups minor/patch bumps and
  covers the npm ecosystem for the Node production runtime.
  Templates gain an AGENTS.md bridge page and `scripts/new_day.py`
  (creates memory/YYYY-MM-DD.md, never overwrites). Node production
  server gained a smoke test that really boots server.js (homepage,
  tarot spreads, payments-closed 410 gate, unauthenticated 401),
  wired into CI after `npm ci`. Node→Flask migration script
  (`fortune-web-v2/scripts/migrate_node_to_flask.py`, dry-run default,
  id-preserving, counted skips, bcrypt warning) with tests.
  benchmark_llm.py gained a deterministic `--mock` backend so the
  harness runs offline in CI (results tagged mode=mock, never quality
  evidence). Full verify: 127 passed / 7 skipped (Python), 11 pass
  (Node), workspace self-check clean.

- Governance baseline: LICENSE, security policy, code of conduct, contributor and
  support guides, issue and pull-request templates, CODEOWNERS, dependabot, and
  `.editorconfig` added. No research content changed.
