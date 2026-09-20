import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const sourcePath = path.join(import.meta.dirname, "api-conformance.ts");
const source = readFileSync(sourcePath, "utf8");

const PINNED_ASSERTIONS = [
  "_Gallery",
  "_PostMedia",
  "_Application",
  "_CaseStatistic",
  "_RssItem",
  "_YoutubeItem",
  "_IntegrationRun",
  "_SippSchedule",
  "_AdminRssItem",
  "_AdminMediaFileStats",
] as const;

describe("api-conformance pinning", () => {
  const proofTuple =
    source.match(/export type __ConformanceProof = \[([\s\S]*?)\]\s*;/)?.[1] ?? "";

  it("declares every pinned assertion as an AssertAssignable alias", () => {
    for (const name of PINNED_ASSERTIONS) {
      expect(source, `${name} alias missing`).toContain(`type ${name} = AssertAssignable`);
    }
  });

  it("references every pinned assertion in the proof tuple", () => {
    for (const name of PINNED_ASSERTIONS) {
      expect(proofTuple, `${name} not referenced by __ConformanceProof`).toContain(name);
    }
  });
});
