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

- Governance baseline: LICENSE, security policy, code of conduct, contributor and
  support guides, issue and pull-request templates, CODEOWNERS, dependabot, and
  `.editorconfig` added. No research content changed.
