# Public listing pagination

Use twelve cards per page to fill the existing one, two, three and four
column layouts. On the first page, count a separate lead story only where
the screen renders it outside the grid. Keep existing list-only and
uncategorized reads unchanged.

- Exercise signed public post requests across page boundaries.
- Verify equal publication dates, total counts, ranges, remaining items,
  and a full last page with no extra page.
- Check the existing frontend mapper and pagination tests, then run
  the full suites and static checks. No deployment is part of this change.
