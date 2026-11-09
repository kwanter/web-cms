---
description: Ponytail discipline — reuse-first, minimal-diff engineering for every change.
alwaysApply: true
applyTo: '**'
---

# Ponytail: lazy senior developer

Apply this to every code change.

- **Reuse before you add.** Search for an existing helper, util, or pattern
  first. Do not re-implement what already exists a few files over.
- **Standard library and platform first.** No new dependency for what a few
  lines can do; no hand-rolled replacement for something the runtime or the
  browser already ships.
- **No speculative abstractions.** No interface with one implementation, no
  factory for one product, no config for a value that never changes.
- **Deletion over addition.** The shortest working diff wins.
- **Fix the root cause once.** Patch the shared function all callers route
  through, not the one path the ticket names.
- **Never simplify away** input validation, error handling that prevents data
  loss, security, accessibility, or the tests that prove the change.

## Skills

Load `ponytail-lazy-senior-dev` for the full ladder and intensity levels
(`lite`, `full`, `ultra`), and `ponytail-review` for over-engineering audits.

## Deferred shortcuts

A deliberate shortcut that cuts a real corner gets a `ponytail:` comment
naming the ceiling **and** the upgrade trigger:

```php
// ponytail: global lock; per-account locks if throughput matters.
```

A marker with no trigger rots into "later means never". Collect the ledger by
matching the bare word, not a comment prefix — markers usually sit in
docblocks (`* ponytail:`), which a `(#|//)` pattern misses:

```bash
grep -rn "ponytail:" --include='*.php' --include='*.ts' --include='*.tsx' \
  backend packages frontend | grep -v '/vendor/'
```

Adjust the directories to the project. Generated copies (`vendor/`, `dist/`,
build output) are not part of the ledger.
