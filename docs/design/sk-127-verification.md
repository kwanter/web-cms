# SK 127 Redesign Verification Record

## Baseline

Before implementation, `npm run test` in `frontend/` passed:

- 135 test files.
- 1,348 tests.
- Vitest 5.0.0, 16.48 seconds.

The runner reported an existing Vite config-loader compatibility advisory.
No suppression was added.

## Palette checks

Ratios calculated from the approved hexadecimal colors using WCAG relative
luminance. These token checks do not replace rendered-page accessibility tests.

| Foreground | Background | Contrast |
| --- | --- | --- |
| `#362722` | `#f6f1eb` | 12.72:1 |
| `#765947` | `#f6f1eb` | 5.68:1 |
| `#fffaf5` | `#9a2109` | 7.80:1 |
| `#fffaf5` | `#8d1f16` | 8.65:1 |
| `#b45309` | `#f6f1eb` | 4.47:1 |
| `#fca311` | `#4a0e0e` | 7.63:1 |

The `#b45309` token is a focus indicator, not a normal-text color on that
surface; its ratio exceeds the 3:1 non-text indicator threshold.

## Unrelated working-tree changes

The pre-existing SQL changes are excluded from implementation and commits.
Baseline SHA-256 fingerprints:

```text
b8e764a80b85aa0bb83e1ccacbff49a22b8dc64f32bddd6675e97f7d16d29bff  ops/sql/README.md
fee96f457e10cfaaf48c81e15cd8494d1ca8a3680497dccc1995d696f8156c3b  ops/sql/schema-v1.22.3-personnel-profiles-46f5a6b1.sql
```

## Completion status

Implementation and post-change verification are in progress. Baseline results
above do not establish that the changed application passes.
