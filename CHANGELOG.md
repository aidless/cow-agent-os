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

- Governance baseline: LICENSE, security policy, code of conduct, contributor and
  support guides, issue and pull-request templates, CODEOWNERS, dependabot, and
  `.editorconfig` added. No research content changed.
