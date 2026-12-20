import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, relative, resolve } from "node:path";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  HISTORICAL_EVIDENCE_MANIFEST,
  classifyCompleteChangedPaths,
  classifyChangedPaths,
  discoverPullRequestPaths,
  discoverPushPaths,
  determineQualificationDecision,
  failedClosedRoute,
  parseNameStatusZ,
  validateEvidenceOwnershipDeclarations,
} from "../../../scripts/historical-evidence-routing.mjs";
import { resolveOwnerSelection } from "../../../scripts/local-ci/selection.mjs";
import { HISTORICAL_QUALIFICATION_BASELINE } from "../../../scripts/historical-qualification-baseline.mjs";

const allFamilies = HISTORICAL_EVIDENCE_MANIFEST.families
  .filter(({ alwaysInOrdinaryCi }) => alwaysInOrdinaryCi !== true)
  .map(({ id }) => id);
const sha = (fill: string) => fill.repeat(40);

const runtimeLocalImportClosure = (entryPath: string): string[] => {
  const root = process.cwd();
  const seen = new Set<string>();
  const queue = [entryPath];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    const source = ts.createSourceFile(
      current,
      readFileSync(resolve(root, current), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const clause = statement.importClause;
      if (clause?.isTypeOnly) continue;
      if (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings)
          && clause.namedBindings.elements.every((specifier) => specifier.isTypeOnly)) continue;
      const specifier = statement.moduleSpecifier.text;
      if (!specifier.startsWith(".")) continue;
      const resolved = ts.resolveModuleName(
        specifier,
        resolve(root, current),
        { moduleResolution: ts.ModuleResolutionKind.Bundler },
        ts.sys,
      ).resolvedModule;
      if (!resolved) continue;
      const localPath = relative(root, resolved.resolvedFileName).replaceAll("\\", "/");
      if (localPath.startsWith("scripts/") || localPath.startsWith("src/")) queue.push(localPath);
    }
  }
  return [...seen].filter((path) => path.startsWith("src/")).sort();
};

describe("historical evidence change routing", () => {
  it("routes release evidence readers and their exact regression inputs through shared qualification", () => {
    const paths = [
      "scripts/retained-release.mjs",
      "scripts/retained-qualified-archive.mjs",
      "scripts/retained-release-workflow.mjs",
      "scripts/release-single.mjs",
      "scripts/release-run-identity.mjs",
      "scripts/pages-artifact.mjs",
      "scripts/verify-published-pages.mjs",
      "scripts/release-artifact-preflight.mjs",
      "scripts/deploy-production.mjs",
      "scripts/deploy-qualified-inventory.mjs",
      "src/tests/unit/releaseEvidenceTransport.test.ts",
      "src/tests/unit/releaseConsumerTransport.integration.test.ts",
      "src/tests/unit/cancelledPublicationAssociation.test.ts",
      "src/tests/unit/singleDeploymentAssociation.test.ts",
      "src/tests/unit/retainedQualifiedArchive.test.ts",
      "src/tests/unit/releaseSingle.test.ts",
      "src/tests/unit/deployProduction.test.ts",
      "src/tests/unit/fixtures/cancelled-c-qualified.zip",
      "src/tests/unit/fixtures/cancelled-publication-c.json",
      "src/tests/unit/fixtures/rejected-publication-attempt1.json",
    ];
    // Check each route alone so a separate broad path cannot conceal a gap.
    for (const path of paths) {
      expect(classifyCompleteChangedPaths([path]), path).toMatchObject({
        decision: "QUALIFIED", families: allFamilies, broad: true,
        pathOwnership: [{ path, classification: "qualification-infrastructure", unresolved: false,
          historicalValidators: allFamilies, ordinaryCiOwners: expect.arrayContaining([
            "ordinary-ci:evidence:check:m7r", "ordinary-ci:evidence:check:m7v",
          ]) }],
      });
    }
    const { owners } = JSON.parse(readFileSync("scripts/local-ci/owners.json", "utf8"));
    const selection = resolveOwnerSelection(paths, owners, p => ts.sys.fileExists(p));
    expect(selection).toMatchObject({
      ownerIds: expect.arrayContaining(["release-evidence"]), unknownPaths: [], provisionalPaths: [],
      fullVitest: true, staleTests: [], incompleteReasons: [],
    });
    expect(owners).toContainEqual(expect.objectContaining({
      id: "release-evidence", paths: expect.arrayContaining(paths),
      tests: expect.arrayContaining(paths.filter(p => p.endsWith(".test.ts"))),
    }));
    expect(classifyCompleteChangedPaths(["scripts/local-ci/owners.json"]).pathOwnership).toMatchObject([
      { classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:unit-tests"] },
    ]);
    for (const path of ["src/tests/unit/unregisteredReleaseEvidence.test.ts", "src/tests/unit/fixtures/unknownEvidence.zip"]) {
      expect(classifyCompleteChangedPaths([...paths, path])).toMatchObject({
        decision: "UNVERIFIED", reasons: expect.arrayContaining([`unmapped-evidence-verification-dependency:${path}`]),
      });
    }
  });

  it("assigns the full release and cutover increment without provisional fallback", () => {
    const qualification = [
      "scripts/qualified-artifact-issuer.mjs", "scripts/qualified-artifact-verify.mjs",
      "scripts/release-artifact-qualify.mjs", "scripts/release-candidate-eligibility.mjs",
    ];
    const paths = [...qualification, "docs/development/ISOLATED-HOSTED-REHEARSAL.md",
      "docs/development/RELEASE_CUTOVER.md", "src/tests/release/cutover.mjs"];
    const { owners } = JSON.parse(readFileSync("scripts/local-ci/owners.json", "utf8"));
    for (const path of paths) {
      const selected = resolveOwnerSelection([path], owners, p => ts.sys.fileExists(p));
      expect(selected, path).toMatchObject({
        ownerIds: expect.arrayContaining(["release-evidence"]), unknownPaths: [], provisionalPaths: [],
        staleTests: [], incompleteReasons: [],
      });
      if (path === "src/tests/release/cutover.mjs") expect(selected.fullVitest).toBe(true);
      else expect(selected.tests).toEqual(expect.arrayContaining([
        "src/tests/unit/qualifiedArtifactVerify.test.ts", "src/tests/unit/releaseArtifactQualification.test.ts",
        "src/tests/unit/releaseCandidate.test.ts", "src/tests/unit/a2Enforcement.test.ts",
      ]));
    }
    for (const path of qualification) {
      expect(classifyCompleteChangedPaths([path]), path).toMatchObject({
        decision: "QUALIFIED", families: allFamilies, broad: true,
      });
    }
  });

  it("keeps ordinary application changes outside the frozen archive lane", () => {
    expect(classifyChangedPaths(["src/components/simulator/SceneViewport.tsx"])).toMatchObject({
      decision: "NOT_APPLICABLE",
      families: [],
      broad: false,
      pathOwnership: [{
        path: "src/components/simulator/SceneViewport.tsx",
        classification: "non-evidence",
        historicalValidators: [],
        ordinaryCiOwners: [],
        unresolved: false,
      }],
    });
  });

  it("classifies an explicit legitimate architecture document consistently for development", () => {
    expect(classifyCompleteChangedPaths(["docs/architecture/new-camera-movement-design.md"])).toMatchObject({
      decision: "NOT_APPLICABLE",
      pathOwnership: [{
        path: "docs/architecture/new-camera-movement-design.md",
        classification: "non-evidence",
        historicalValidators: [],
        ordinaryCiOwners: [],
        unresolved: false,
      }],
    });
  });

  it("fails closed on unknown additions under registered or explicitly archive-named roots", () => {
    for (const path of [
      "docs/architecture/anatomy-gpu-blend-intermediate/unregistered-report.json",
      "docs/architecture/opaque-archive-directory/new.json",
      "docs/architecture/new-evidence-index.json",
    ]) {
      expect(classifyCompleteChangedPaths([path])).toMatchObject({
        decision: "UNVERIFIED",
        broad: true,
        pathOwnership: [{ path, classification: "unresolved", unresolved: true }],
      });
    }
  });

  it("routes the cage phase test to ordinary unit CI while unknown evidence remains unresolved", () => {
    expect(classifyCompleteChangedPaths(["src/tests/unit/cagePhaseEvidence.test.ts"]).pathOwnership[0]).toMatchObject({ classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:unit-tests"], unresolved: false });
    expect(classifyCompleteChangedPaths(["src/tests/unit/unregisteredEvidence.test.ts"]).decision).toBe("UNVERIFIED");
  });

  it("routes the audited Mirror Shift capture dependencies while keeping unknown captures fail-closed", () => {
    const paths = [
      "src/render/MirrorShiftObserverPlanarCapture.tsx",
      "src/render/mirrorShiftPlanarCapture.ts",
      "src/render/groundGlassCleanupEvidence.ts",
      "src/render/groundGlassDofShaderSources.ts",
      "playwright.mirror-shift-reflection.config.ts",
    ];
    expect(classifyCompleteChangedPaths(paths)).toMatchObject({
      decision: "NOT_APPLICABLE",
      pathOwnership: paths.map((path) => ({
        path, classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:mirror-shift-reflection"], unresolved: false,
      })),
    });
    const unknown = "src/render/unregisteredMirrorCapture.tsx";
    const route = classifyCompleteChangedPaths([...paths, unknown]);
    expect(route.decision).toBe("UNVERIFIED");
    expect(route.reasons).toContain(`unmapped-evidence-verification-dependency:${unknown}`);
    expect(classifyCompleteChangedPaths([...paths, "scripts/historical-evidence-manifest.json"])).toMatchObject({
      decision: "QUALIFIED", families: allFamilies, broad: true,
    });
  });

  it("rejects unregistered ordinary-CI owners and broad legacy roots", () => {
    const invalidOwner = structuredClone(HISTORICAL_EVIDENCE_MANIFEST);
    Object.defineProperty(invalidOwner.ordinaryCiPaths.find(({ path }) => path === "src/render/sceneCapacityBenchmarkQualification.ts")!, "owner", { value: "ordinary-ci:invented-check" });
    expect(validateEvidenceOwnershipDeclarations(invalidOwner)).toMatchObject({
      valid: false,
      errors: ["ordinary-ci-owner-unregistered:path:src/render/sceneCapacityBenchmarkQualification.ts:ordinary-ci:invented-check"],
    });

    const broadRoot = structuredClone(HISTORICAL_EVIDENCE_MANIFEST);
    Object.defineProperty(broadRoot.legacyEvidenceRoots, "0", { value: "docs/architecture/" });
    expect(validateEvidenceOwnershipDeclarations(broadRoot).errors)
      .toContain("legacy-evidence-roots-incomplete-or-too-broad");
    expect(validateEvidenceOwnershipDeclarations(HISTORICAL_EVIDENCE_MANIFEST).valid).toBe(true);
  });

  it("keeps legacy detection roots explicit and covering every nested baseline archive", () => {
    const roots = HISTORICAL_EVIDENCE_MANIFEST.legacyEvidenceRoots;
    expect(roots).not.toContain("docs/architecture/");
    for (const { path } of HISTORICAL_QUALIFICATION_BASELINE.entries.filter(({ disposition }) =>
      disposition === "legacy-archival-unverified")) {
      const parent = path.slice(0, path.lastIndexOf("/") + 1);
      if (parent.startsWith("docs/architecture/") && parent !== "docs/architecture/") {
        expect(roots.some((root) => parent.startsWith(root)), path).toBe(true);
      }
    }
  });

  it("accepts only the audited checkout bytes and fails closed for changed or missing test/helpers", () => {
    // Main does not contain the experimental feature files. Exercise the real
    // router and SHA-256 against a temporary checkout with synthetic bytes and
    // matching fixture digests substituted in a copy of the router source.
    const audited = [
      "src/tests/unit/roomAtDawnCaptureSync.test.ts",
      "src/tests/unit/roomAtDawnReflectionCapture.test.ts",
      "src/tests/unit/roomAtDawnComparisonCapture.test.ts",
    ];
    const fixtures = [
      [audited[0], "test-sync", "ee7563ca79ca477988bcde5a7d515526b45506ba209bebe890150ae156a1b037"],
      ["experiments/room-at-dawn/capture-sync.cjs", "helper-sync", "d8ec1b767a648759cc0242c2b78ddb1a255befcd3ccf737cac8c464ccad10874"],
      [audited[1], "test-reflection", "b7993e6674135708663cc6f507c89d7104e31fb681ef0ca326f83dff95ee42ae"],
      ["experiments/room-at-dawn/reflection-capture.js", "helper-reflection", "75b358799453fd9b5b8cde386b03cbbbfbfaa74a819f1d0325d1fcb27d678ebf"],
      [audited[2], "test-comparison", "aca2d1ce20cd31c52dde8d5391371fc870af1574ec339d3ee25eb6c5c144d58c"],
      ["experiments/room-at-dawn/comparison-capture.ts", "helper-comparison", "9f5747c40f86cc016a4f4a1bb09413ef3f5b969ef89bc7bc8a0969e5bd12b597"],
    ];
    const temp = mkdtempSync(resolve(tmpdir(), "historical-capture-audit-"));
    try {
      mkdirSync(resolve(temp, "scripts"), { recursive: true });
      writeFileSync(resolve(temp, "scripts/historical-evidence-manifest.json"),
        readFileSync(resolve(process.cwd(), "scripts/historical-evidence-manifest.json")));
      let routing = readFileSync(resolve(process.cwd(), "scripts/historical-evidence-routing.mjs"), "utf8");
      for (const [path, contents, digest] of fixtures) {
        expect(routing).toContain(digest);
        routing = routing.replace(digest, createHash("sha256").update(contents).digest("hex"));
        const target = resolve(temp, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, contents);
      }
      writeFileSync(resolve(temp, "scripts/routing.mjs"), routing);
      const route = (paths: string[]) => JSON.parse(execFileSync(process.execPath, [
        "--input-type=module", "-e",
        `import { classifyChangedPaths } from './scripts/routing.mjs'; console.log(JSON.stringify(classifyChangedPaths(${JSON.stringify(paths)})));`,
      ], { cwd: temp, encoding: "utf8" }));

      for (const path of audited) expect(route([path])).toMatchObject({ decision: "NOT_APPLICABLE", families: [], broad: false });
      expect(route(audited)).toMatchObject({ decision: "NOT_APPLICABLE", families: [], broad: false });
      for (const helper of ["experiments/room-at-dawn/capture-sync.cjs", "experiments/room-at-dawn/reflection-capture.js", "experiments/room-at-dawn/comparison-capture.ts"]) {
        expect(route([helper])).toMatchObject({ decision: "NOT_APPLICABLE", families: [], broad: false });
      }
      for (const unknown of ["src/tests/unit/roomAtDawnCaptureSyncExtra.test.ts", "src/tests/unit/roomAtDawnReflectionCapture.test.ts.backup", "src/tests/unit/roomAtDawnComparisonCaptureExtra.test.ts", "src/tests/unit/roomatdawncapturesync.test.ts", "src/tests/unit/newCaptureEvidence.test.ts"]) {
        for (const owner of audited) {
          expect(route([owner, unknown])).toMatchObject({ decision: "UNVERIFIED", families: allFamilies, broad: true });
        }
      }
      for (const [path, contents] of fixtures) {
        const target = resolve(temp, path);
        const pairIndex = Math.floor(fixtures.findIndex(([fixturePath]) => fixturePath === path) / 2);
        const owner = audited[pairIndex];
        const helper = fixtures[pairIndex * 2 + 1][0];
        writeFileSync(target, `${contents}-modified`);
        for (const trigger of [owner, helper]) {
          expect(route([trigger])).toMatchObject({ decision: "UNVERIFIED", families: allFamilies, broad: true });
        }
        rmSync(target);
        for (const trigger of [owner, helper]) {
          expect(route([trigger])).toMatchObject({ decision: "UNVERIFIED", families: allFamilies, broad: true });
        }
        // A directory at the audited file path exercises a real read error
        // without relying on chmod behavior or the test user's privileges.
        mkdirSync(target);
        for (const trigger of [owner, helper]) {
          expect(route([trigger])).toMatchObject({ decision: "UNVERIFIED", families: allFamilies, broad: true });
        }
        rmSync(target, { recursive: true });
        writeFileSync(target, contents);
      }
      const historical = "docs/architecture/ground-glass-m7e-r187-gather-b1/captures/architecture-rise.json";
      expect(route([...audited, historical])).toMatchObject({ decision: "QUALIFIED", families: classifyChangedPaths([historical]).families, broad: false });
      expect(route([audited[2], historical])).toMatchObject({ decision: "QUALIFIED", families: classifyChangedPaths([historical]).families, broad: false });
    } finally { rmSync(temp, { recursive: true, force: true }); }
  });

  it("owns the complete Dream Loop capture bundle only when all reviewed inputs are available", () => {
    const paths = [
      "scripts/dream-loop/capture.mjs",
      "scripts/dream-loop/pilots/interior-corner.json",
      "playwright.dream-loop.config.ts",
      "src/tests/e2e/dream-loop-capture.spec.ts",
      "src/tests/helpers/dreamLoopCaptureReadiness.ts",
      "src/tests/unit/dreamLoopCaptureReadiness.test.ts",
    ];
    const root = mkdtempSync(resolve(tmpdir(), "historical-dream-loop-audit-"));
    try {
      writeFileSync(resolve(root, "historical-evidence-manifest.json"),
        readFileSync("scripts/historical-evidence-manifest.json"));
      let router = readFileSync("scripts/historical-evidence-routing.mjs", "utf8");
      // The independent infrastructure PR does not contain the later scene
      // feature. Exercise the same hash gate with this checkout's file bytes.
      for (const path of paths) {
        const declaration = router.split("\n").find((line) => line.startsWith(`  ["${path}", "`));
        expect(declaration, path).toBeDefined();
        const pin = declaration!.match(/[0-9a-f]{64}/)![0];
        const bytes = readFileSync(path);
        router = router.replace(pin, createHash("sha256").update(bytes).digest("hex"));
        const target = resolve(root, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, bytes);
      }
      writeFileSync(resolve(root, "router.mjs"), router);
      const route = (changed: string[]) => JSON.parse(execFileSync(process.execPath, [
        "--input-type=module", "-e",
        `import { classifyCompleteChangedPaths } from "./router.mjs"; process.stdout.write(JSON.stringify(classifyCompleteChangedPaths(JSON.parse(process.argv[1]))));`,
        JSON.stringify(changed),
      ], { cwd: root, encoding: "utf8" }));
      const intended = route(paths);
      expect(intended).toMatchObject({ decision: "NOT_APPLICABLE", families: [], broad: false });
      expect(intended.pathOwnership).toEqual(paths.map((path) => ({
        path,
        classification: "ordinary-ci",
        historicalValidators: [],
        ordinaryCiOwners: ["ordinary-ci:application-ci", "ordinary-ci:unit-tests", "ordinary-ci:evidence:check:m7v"],
        unresolved: false,
      })));

      const archive = "docs/architecture/ground-glass-m7e-r187-gather-b1/captures/architecture-rise.json";
      const archiveOnly = route([archive]);
      expect(archiveOnly.families).toEqual(expect.arrayContaining(["M7E", "M7G", "M7K"]));
      expect(route([...paths, archive])).toMatchObject({
        decision: "QUALIFIED", families: archiveOnly.families, broad: false,
      });
      const unknown = "scripts/dream-loop/unknown-evidence-capture.mjs";
      expect(route([...paths, unknown])).toMatchObject({
        decision: "UNVERIFIED", reasons: expect.arrayContaining([`unmapped-evidence-verification-dependency:${unknown}`]),
      });

      for (const path of paths) {
        const target = resolve(root, path);
        const accepted = readFileSync(target);
        // Changing only a control file must be sufficient to trip the audit.
        writeFileSync(target, Buffer.concat([accepted, Buffer.from("\nchanged")]));
        expect(route([path])).toMatchObject({ decision: "UNVERIFIED", families: allFamilies });
        // A runner-only change cannot hide an altered or unavailable helper.
        expect(route([paths[0]!]).decision).toBe("UNVERIFIED");
        rmSync(target);
        expect(route([path]).decision).toBe("UNVERIFIED");
        writeFileSync(target, accepted);
      }
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it("audits the current tourbillon producer and each of its local inputs", () => {
    const owner = "src/tests/render-quality/e2e/macro-tourbillon-reviewfix-capture.spec.ts";
    const files = [owner, "src/tests/e2e/helpers/stepRangeInput.ts", "playwright.macro-tourbillon-hardware.config.ts"];
    expect(runtimeLocalImportClosure(owner)).toEqual(files.slice(0, 2).sort());
    for (const file of files) expect(classifyChangedPaths([file])).toMatchObject({ decision: "NOT_APPLICABLE" });
    expect(classifyChangedPaths([owner, "src/tests/render-quality/e2e/unknown-capture.spec.ts"]))
      .toMatchObject({ decision: "UNVERIFIED", broad: true });
    const temp = mkdtempSync(resolve(tmpdir(), "tourbillon-capture-audit-"));
    try {
      mkdirSync(resolve(temp, "scripts"), { recursive: true });
      writeFileSync(resolve(temp, "scripts/historical-evidence-manifest.json"), readFileSync(resolve(process.cwd(), "scripts/historical-evidence-manifest.json")));
      writeFileSync(resolve(temp, "scripts/routing.mjs"), readFileSync(resolve(process.cwd(), "scripts/historical-evidence-routing.mjs")));
      for (const file of files) {
        const target = resolve(temp, file);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, readFileSync(resolve(process.cwd(), file)));
      }
      for (const file of files) {
        const target = resolve(temp, file);
        const original = readFileSync(target);
        writeFileSync(target, "changed");
        for (const trigger of files) {
          const result = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", `import { classifyChangedPaths } from './scripts/routing.mjs'; console.log(JSON.stringify(classifyChangedPaths(${JSON.stringify([trigger])})));`], { cwd: temp, encoding: "utf8" }));
          expect(result.decision).toBe("UNVERIFIED");
        }
        writeFileSync(target, original);
      }
    } finally { rmSync(temp, { recursive: true, force: true }); }
  });

  it("treats a verified empty event diff as non-applicable while unavailable paths fail closed", () => {
    expect(classifyCompleteChangedPaths([])).toMatchObject({
      decision: "NOT_APPLICABLE",
      families: [],
      reasons: ["complete-changed-file-set-is-empty"],
    });
    expect(classifyChangedPaths([]).decision).toBe("UNVERIFIED");
  });

  it("routes the native qualification prerequisite policy test through all supported historical families", () => {
    const result = classifyChangedPaths(["src/tests/unit/nativeWebGpuQualificationPrerequisite.test.ts"]);
    expect(result.decision).toBe("QUALIFIED");
    expect(result.families).toEqual(["M7E", "M7F", "M7G", "M7H", "M7I", "M7J", "M7K", "M7L", "M7M", "M7N", "M7O", "M7P", "M7Q", "M7W"]);
    expect(result.reasons).toContain("shared-qualification-path:src/tests/unit/nativeWebGpuQualificationPrerequisite.test.ts");
  });

  it("routes an M7E capture change through its standalone replay and M7G consumer", () => {
    expect(classifyChangedPaths([
      "docs/architecture/ground-glass-m7e-r187-gather-b1/captures/architecture-rise.json",
    ])).toMatchObject({
      decision: "QUALIFIED",
      families: ["M7E", "M7G", "M7H", "M7I", "M7J", "M7K", "M7L", "M7M", "M7Q"],
    });
  });

  it("routes both M7E architecture documents through the registered replay owner", () => {
    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7E_R187_GATHER_B1.md",
      "docs/architecture/GROUND_GLASS_M7E_R187_GATHER_B1_AUDIT.md",
    ])).toMatchObject({
      decision: "QUALIFIED",
      families: ["M7E", "M7G", "M7H", "M7I", "M7J", "M7K", "M7L", "M7M", "M7Q"],
      broad: false,
    });
  });

  it("routes scene-capacity qualification source and test changes to their ordinary unit-test owner", () => {
    expect(classifyChangedPaths([
      "src/render/sceneCapacityBenchmarkQualification.ts",
      "src/tests/unit/sceneCapacityBenchmarkQualification.test.ts",
    ])).toMatchObject({
      decision: "NOT_APPLICABLE",
      families: [],
      broad: false,
      currentOwners: ["ordinary-ci:unit-tests"],
      pathOwnership: [
        expect.objectContaining({ classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:unit-tests"] }),
        expect.objectContaining({ classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:unit-tests"] }),
      ],
    });
  });

  it("routes exact A1 retained evidence inputs to their unit integrity owner and fails closed for neighbors", () => {
    const paths = [
      "docs/architecture/environment-readiness/10-ground-glass-diagnostic-qualification.md",
      "docs/architecture/environment-readiness/a1-evidence/record.json",
      "docs/architecture/environment-readiness/a1-evidence/depth-edge.json",
      "scripts/validate-a1-retained-evidence.mjs",
      "src/tests/unit/a1RetainedEvidence.test.ts",
      "scripts/ground-glass-a1/capture.mjs",
      "scripts/ground-glass-a1/assess.mjs",
      "scripts/ground-glass-a1/rtt-tap.txt",
      "scripts/ground-glass-a1/source-injection.mjs",
      "scripts/ground-glass-a1/pixel-provenance.mjs",
      "src/tests/unit/groundGlassA1PixelProvenance.test.ts",
      "src/tests/unit/groundGlassA1SourceInjection.test.ts",
      "scripts/ground-glass-a1/capture-d6.mjs",
      "scripts/ground-glass-a1/assess-d6.mjs",
      "scripts/ground-glass-a1/capture-optical-varied.mjs",
      "docs/architecture/environment-readiness/a1-d6-reference.md",
      "src/tests/unit/a1IntegratedFullEvidence.test.ts",
      "src/tests/unit/groundGlassA1D6.test.ts",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/0335c59d2b21baa107853cc0214fca67499b41031260308242c514f363fa81d6.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/15228ce787c6a2e855b279ca0c1b125e035f22d8f46cef0bbc5f51cc0ec81758.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/25b6d7280cbcdcbf7f2b02096190ed4f77d4198801a370004587380bc38e1808.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/2dededda409007a81555e971648732abd58514f113168d370ed70fc739c4ea30.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/7317b7e2245335e90a612c3ebe69b00efdeb031e5feb17501bbdf1dd3ea4d189.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/93ba8d3c27c4f9e0892853f13ad78a070ed8275932cbf1b575ec3d787fa72a7f.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/93d8a01e9c1e7aebcce8a4d18cb9f8d5b27650fce718c9d0bf0ccfe3ec455106.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/cb4980f8fa76327f184448c2a9ddc7a36e7daf0d62e9b38fb89aee424dfa5b2b.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/d05f78ec5cfb3e8bfc007d785c4e08c5a2da1e878ad79c1ca015a6cbe8b5bf67.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/blobs/fad372fbcc8f2285ae0fbd1dc13f7e98343112d708261bb6489766808fb95190.bin.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/d6/captures.json.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-candidate.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-excessiveBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-legacy.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-restored.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-wrongCoc.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/coc-zeroBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-candidate.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-excessiveBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-legacy.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-restored.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-wrongCoc.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/output-zeroBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied/source.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical-varied.json",
      "docs/architecture/environment-readiness/a1-evidence/current/record-f1.json",
      "scripts/ground-glass-a1/capture-optical-evidence.mjs",
      "src/tests/unit/a1IntegratedEvidence.test.ts",
      "docs/architecture/environment-readiness/a1-evidence/current/blobs/8bb842dbc448ba02a482eca7e3fe1fc7857cdf50804e849188e7f37f6aba85aa.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/blobs/99115eac2aa0f0c271c625bd5f67c0a5022041bb514d0802f7e8dec909192984.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/blobs/dfe9b25307cd6fc1667afdd93439cf9e9900c4ee9e375e46ea61ca71d417e9b5.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/blobs/e9f9838df4f534be0db270f4d9a363232c35cdb8e467792e4189b4db0c788afc.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/blobs/ffcf55ba863149c9fcc6efee9da06da90f5aa5ecfd42656ee99bb8b315a60b8a.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/frames.json",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-candidate.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-excessiveBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-legacy.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-restored.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-wrongCoc.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/coc-zeroBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-candidate.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-excessiveBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-legacy.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-restored.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-wrongCoc.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/output-zeroBlur.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical/source.rgba.gz",
      "docs/architecture/environment-readiness/a1-evidence/current/optical.json",
      "docs/architecture/environment-readiness/a1-evidence/current/record.json",
    ];
    const result = classifyChangedPaths(paths);
    expect(result.decision).toBe("NOT_APPLICABLE");
    expect(result.currentOwners).toContain("ordinary-ci:unit-tests");
    expect(result.pathOwnership.every((item) =>
      item.classification === "ordinary-ci" && item.ordinaryCiOwners.includes("ordinary-ci:unit-tests")
    )).toBe(true);
    expect(classifyChangedPaths([
      "docs/architecture/environment-readiness/a1-evidence/unknown-capture.json",
      "docs/architecture/environment-readiness/a1-evidence/current/unknown-capture.json",
    ]).decision).toBe("UNVERIFIED");
    for (const family of ["M7S", "M7T", "M7U"]) {
      expect(classifyChangedPaths([`docs/architecture/ground-glass-${family.toLowerCase()}-new/report.json`]).decision)
        .toBe("UNVERIFIED");
    }
  });

  it("routes the tested A2 capture and oracle only by exact path", () => {
    for (const path of ["scripts/ground-glass-a2/capture.mjs", "src/tests/unit/groundGlassA2CaptureOracle.test.ts"]) {
      const result = classifyChangedPaths([path]);
      expect(result.decision).toBe("NOT_APPLICABLE");
      expect(result.currentOwners).toContain("ordinary-ci:unit-tests");
    }
    expect(classifyChangedPaths(["scripts/ground-glass-a2/unknown-capture.mjs"]).decision).toBe("UNVERIFIED");
  });

  it("routes the exact AS2 authority descriptor as shared qualification infrastructure", () => {
    const path = "scripts/ground-glass-a2/authority-policy.json";
    const result = classifyChangedPaths([path]);
    expect(result.decision).toBe("QUALIFIED");
    expect(result.reasons).toContain(`shared-qualification-path:${path}`);
    expect(result.pathOwnership).toEqual([expect.objectContaining({
      path, classification: "qualification-infrastructure", unresolved: false,
    })]);
    expect(classifyChangedPaths(["scripts/ground-glass-a2/unknown-capture.mjs"]).decision).toBe("UNVERIFIED");
  });

  it("routes multiple report families and closes shared report dependencies", () => {
    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7H_BROAD_E2E_TRIAGE_REPORT.json",
      "docs/architecture/ground-glass-m7q-light-peer-trace-ab/capture/final/normalized-captures.json",
    ])).toMatchObject({
      decision: "QUALIFIED",
      families: ["M7H", "M7I", "M7J", "M7K", "M7L", "M7M", "M7Q"],
      currentOwners: ["ordinary-ci:evidence:check:m7r"],
    });
  });

  it("routes shared runtime modules used by the M7E and M7F replay graphs", () => {
    for (const family of HISTORICAL_EVIDENCE_MANIFEST.families.filter(({ id }) => id === "M7E" || id === "M7F")) {
      for (const path of family.replaySourcePaths ?? []) {
        const result = classifyChangedPaths([path]);
        expect(result.decision, path).toBe("QUALIFIED");
        expect(result.families, path).toContain(family.id);
      }
    }

    for (const [familyId, replayEntry] of [
      ["M7E", "scripts/replayM7eEvidence.ts"],
      ["M7F", "scripts/replayM7fPresentationEvidence.ts"],
    ] as const) {
      const family = HISTORICAL_EVIDENCE_MANIFEST.families.find(({ id }) => id === familyId);
      expect(family?.replaySourcePaths?.slice().sort()).toEqual(runtimeLocalImportClosure(replayEntry));
    }

    for (const path of [
      "src/render/webgpu/groundGlassPresentationReference.ts",
      "src/render/groundGlassM6bSpatialConformance.ts",
      "src/render/groundGlassInspectionWindow.ts",
    ]) {
      const result = classifyChangedPaths([path]);
      expect(result.families, path).toContain("M7F");
      expect(result.families, path).toContain("M7G");
    }
  });

  it("routes changed M7G, M7H, M7I, and M7J inputs to every retained report consumer", () => {
    const m7g = classifyChangedPaths([
      "docs/architecture/ground-glass-m7g-r187/validation/broad-e2e-playwright.json",
    ]);
    expect(m7g.families).toEqual([
      "M7G", "M7H", "M7I", "M7J", "M7K", "M7L", "M7M", "M7Q",
    ]);
    expect(m7g.currentOwners).toContain("ordinary-ci:evidence:check:m7r");

    for (const [path, expectedInitial] of [
      ["docs/architecture/GROUND_GLASS_M7H_BROAD_E2E_TRIAGE_REPORT.json", "M7H"],
      ["docs/architecture/GROUND_GLASS_M7I_BROAD_E2E_REMEDIATION_REPORT.json", "M7I"],
      ["docs/architecture/GROUND_GLASS_M7J_FOUR_WORKER_STABILITY_REPORT.json", "M7J"],
    ] as const) {
      const result = classifyChangedPaths([path]);
      expect(result.families).toContain(expectedInitial);
      expect(result.families).toContain("M7K");
      expect(result.families).toContain("M7L");
      expect(result.families).toContain("M7M");
    }

    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7O_CANVAS_ASSERTION_TIMING_REPORT.json",
    ]).families).toEqual(["M7O", "M7Q"]);
    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7P_ASSERTION_SCHEDULING_REPORT.json",
    ]).families).toEqual(["M7P", "M7Q"]);
  });

  it("routes changes to shared verification code, declarations, tests, schema, and workflows broadly", () => {
    for (const path of [
      "package-lock.json",
      ".github/workflows/historical-qualification.yml",
      "scripts/historical-evidence-manifest.json",
      "scripts/fixtures/historical-qualification-production-incident.json",
      "scripts/historical-qualification-baseline.json",
      "scripts/historical-qualification-baseline.d.mts",
      "scripts/historical-qualification-baseline.mjs",
      "scripts/historical-production-release.d.mts",
      "scripts/historical-production-release.mjs",
      "scripts/run-historical-qualification-incident-regression.mjs",
      "scripts/historical-evidence-routing.d.mts",
      "scripts/historical-qualification-ci-gate.d.mts",
      "src/tests/unit/historicalEvidenceRouting.test.ts",
      "src/tests/unit/historicalQualificationGate.test.ts",
      "src/tests/unit/historicalProductionRelease.test.ts",
      "src/tests/unit/historicalQualificationBaseline.test.ts",
      "src/tests/unit/m7kCaptureWorkflow.test.ts",
    ]) {
      expect(classifyChangedPaths([path])).toMatchObject({ decision: "QUALIFIED", families: allFamilies, broad: true });
    }
  });

  it("routes report deletion and both sides of a rename", () => {
    const deleted = classifyChangedPaths(["docs/architecture/GROUND_GLASS_M7P_ASSERTION_SCHEDULING_REPORT.json"]);
    const renamed = classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7P_ASSERTION_SCHEDULING_REPORT.json",
      "docs/archive/retired-m7p-report.json",
    ]);
    expect(deleted.families).toContain("M7P");
    expect(renamed.families).toContain("M7P");
  });

  it("keeps M7V current-policy ownership in ordinary CI and routes its inputs to M7W", () => {
    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7V_E2E_SKIP_GOVERNANCE_REPORT.json",
    ])).toMatchObject({
      decision: "QUALIFIED",
      families: ["M7W"],
      currentOwners: ["ordinary-ci:evidence:check:m7v"],
      pathOwnership: [expect.objectContaining({
        classification: "historical-validator",
        historicalValidators: ["M7W"],
        ordinaryCiOwners: ["ordinary-ci:evidence:check:m7v"],
      })],
    });
  });

  it("retains M7R's immutable workflow contract in ordinary CI without running it twice", () => {
    expect(classifyChangedPaths([
      "docs/architecture/GROUND_GLASS_M7R_BROAD_E2E_QUALIFICATION_RECOVERY_REPORT.json",
    ])).toMatchObject({
      decision: "NOT_APPLICABLE",
      families: [],
      currentOwners: ["ordinary-ci:evidence:check:m7r"],
      pathOwnership: [expect.objectContaining({
        classification: "ordinary-ci",
        ordinaryCiOwners: ["ordinary-ci:evidence:check:m7r"],
      })],
    });
  });

  it("includes ordinary-CI-owned families in an explicit full archive replay", () => {
    const full = classifyChangedPaths([], { forceFull: true, includeUnsupported: true });
    expect(full.families).toContain("M7R");
    expect(full.decision).toBe("UNVERIFIED");
    expect(full.unsupported.map(({ id }) => id)).toEqual(["M7S", "M7T", "M7U"]);
  });

  it("does not invent verifiers for unsupported or unknown evidence inputs", () => {
    const unsupported = classifyChangedPaths(["docs/architecture/GROUND_GLASS_M7U_CAPTURE_REPORT.json"]);
    const unknown = classifyChangedPaths(["docs/architecture/new-capture-evidence-index.json"]);
    expect(unsupported.decision).toBe("UNVERIFIED");
    expect(unsupported.unsupported).toContainEqual(expect.objectContaining({ id: "M7U" }));
    expect(unsupported.families).toEqual(allFamilies);
    expect(unknown.decision).toBe("UNVERIFIED");
    expect(unknown.families).toEqual(allFamilies);
  });

  it("keeps fail-closed outcomes distinct from a successful or non-applicable route", () => {
    expect(determineQualificationDecision({ routeDecision: "NOT_APPLICABLE", hasFamilies: false })).toBe("NOT_APPLICABLE");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED", hasFamilies: true })).toBe("QUALIFIED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", hasFamilies: true })).toBe("QUALIFIED_WITH_LEGACY_ARCHIVAL");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", hasFamilies: true, validatorFailure: true })).toBe("FAILED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED_WITH_LEGACY_ARCHIVAL", hasFamilies: true, sourceFailure: true })).toBe("UNVERIFIED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED", hasFamilies: true, validatorFailure: true })).toBe("FAILED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED", hasFamilies: true, sourceFailure: true, validatorFailure: true })).toBe("UNVERIFIED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED", hasFamilies: true, sourceFailure: true })).toBe("UNVERIFIED");
    expect(determineQualificationDecision({ routeDecision: "QUALIFIED", hasFamilies: true, missingArtifacts: true })).toBe("UNVERIFIED");
    expect(determineQualificationDecision({ routeDecision: "UNVERIFIED", hasFamilies: true })).toBe("UNVERIFIED");
    expect(failedClosedRoute("api-unavailable")).toMatchObject({ decision: "UNVERIFIED", families: allFamilies, broad: true });
  });
});

describe("historical evidence event discovery", () => {
  const repository = "chau-hm/view-camera-simulator";
  const eventForPull = () => ({
    repository: { full_name: repository },
    pull_request: {
      number: 42,
      head: { sha: sha("a"), ref: "feature/evidence", repo: { full_name: "fork/evidence" } },
      base: { sha: sha("b"), ref: "main", repo: { full_name: repository } },
    },
  });

  it("reads every PR file page and includes the source side of a rename", async () => {
    const calls: string[] = [];
    const apiRequest = async (path: string) => {
      calls.push(path);
      if (path.endsWith("/pulls/42")) {
        return { number: 42, state: "open", changed_files: 101, head: { sha: sha("a") }, base: { sha: sha("b"), ref: "main", repo: { full_name: repository } } };
      }
      if (path.endsWith("page=1")) return Array.from({ length: 100 }, (_, index) => ({ filename: `src/tests/e2e/m7e-case-${index}.spec.ts`, status: "modified" }));
      if (path.endsWith("page=2")) return [{ filename: "docs/architecture/new-m7f-report.json", previous_filename: "docs/architecture/old-m7f-report.json", status: "renamed" }];
      return [];
    };
    const result = await discoverPullRequestPaths(eventForPull(), { repository, apiRequest });
    expect(calls).toHaveLength(4);
    expect(result.paths).toContain("docs/architecture/old-m7f-report.json");
    expect(result.paths).toContain("docs/architecture/new-m7f-report.json");
    expect(result.paths).toHaveLength(102);
  });

  it("rejects a stale PR head or base revision", async () => {
    const apiRequest = async (path: string) => path.endsWith("/pulls/42")
      ? { number: 42, state: "open", changed_files: 1, head: { sha: sha("c") }, base: { sha: sha("b"), ref: "main", repo: { full_name: repository } } }
      : [];
    await expect(discoverPullRequestPaths(eventForPull(), { repository, apiRequest })).rejects.toThrow("stale");
  });

  it("rejects a PR revision that changes while file pagination is in progress", async () => {
    let pullReads = 0;
    const apiRequest = async (path: string) => {
      if (path.endsWith("/pulls/42")) {
        pullReads += 1;
        return { number: 42, state: "open", changed_files: 1, head: { sha: pullReads === 1 ? sha("a") : sha("c") }, base: { sha: sha("b"), ref: "main", repo: { full_name: repository } } };
      }
      return [{ filename: "docs/architecture/GROUND_GLASS_M7E_REPORT.json", status: "modified" }];
    };
    await expect(discoverPullRequestPaths(eventForPull(), { repository, apiRequest })).rejects.toThrow("changed-during-file-pagination");
  });

  it("rejects failed and incomplete PR file pagination instead of treating it as N/A", async () => {
    const staleCountApi = async (path: string) => path.endsWith("/pulls/42")
      ? { number: 42, state: "open", changed_files: 101, head: { sha: sha("a") }, base: { sha: sha("b"), ref: "main", repo: { full_name: repository } } }
      : path.endsWith("page=1")
        ? Array.from({ length: 100 }, (_, index) => ({ filename: `src/evidence-${index}.json`, status: "modified" }))
        : [];
    await expect(discoverPullRequestPaths(eventForPull(), { repository, apiRequest: staleCountApi })).rejects.toThrow("pagination-incomplete");
    await expect(discoverPullRequestPaths(eventForPull(), { repository, apiRequest: async () => { throw new Error("rate limited"); } })).rejects.toThrow("rate limited");
  });

  it("parses additions, deletions, modifications, and rename pairs from the push diff", () => {
    expect(parseNameStatusZ("A\0added.json\0D\0deleted.json\0M\0changed.json\0R100\0old.json\0new.json\0"))
      .toEqual(["added.json", "deleted.json", "changed.json", "old.json", "new.json"]);
  });

  it("discovers an exact push range and the main merge-base for a newly created branch", async () => {
    const before = sha("b");
    const after = sha("a");
    const runGit = async (args: string[]) => {
      if (args[0] === "rev-parse") return `${after}\n`;
      if (args[0] === "cat-file") return { status: 0, stdout: "", stderr: "" };
      if (args[0] === "diff") return "M\0docs/architecture/GROUND_GLASS_M7E_REPORT.json\0";
      if (args[0] === "merge-base") return `${before}\n`;
      if (args[0] === "fetch") return "";
      throw new Error(`unexpected git command ${args[0]}`);
    };
    const push = await discoverPushPaths({ before, after }, { runGit });
    expect(push.paths).toEqual(["docs/architecture/GROUND_GLASS_M7E_REPORT.json"]);
    const newBranch = await discoverPushPaths({ before: "0".repeat(40), after }, { runGit });
    expect(newBranch.comparisonBaseSha).toBe(before);
    expect(newBranch.paths).toEqual(push.paths);
  });

  it("returns a routing failure when a push predecessor is absent", async () => {
    let beforeChecks = 0;
    const runGit = async (args: string[], _cwd: string, allowFailure = false) => {
      if (args[0] === "rev-parse") return `${sha("a")}\n`;
      if (args[0] === "cat-file") {
        if (args[2].startsWith(sha("b"))) {
          beforeChecks += 1;
          return { status: beforeChecks === 1 ? 1 : 1, stdout: "", stderr: "missing" };
        }
        return { status: 0, stdout: "", stderr: "" };
      }
      if (args[0] === "fetch") return "";
      if (allowFailure) return { status: 1, stdout: "", stderr: "missing" };
      throw new Error(`unexpected git command ${args[0]}`);
    };
    await expect(discoverPushPaths({ before: sha("b"), after: sha("a") }, { runGit })).rejects.toThrow("before-commit-unavailable");
  });
});


describe("RQ1-A qualification policy ownership", () => {
  it("routes the exact policy to ordinary unit tests and keeps unrelated paths separate", () => {
    const profile = classifyChangedPaths(["scripts/rq1a-source-profile.mjs"]);
    expect(profile.pathOwnership[0]).toMatchObject({ classification: "ordinary-ci", ordinaryCiOwners: ["ordinary-ci:unit-tests"], unresolved: false });
    expect(classifyChangedPaths(["scripts/release-artifact-transport.mjs"])).toMatchObject({ broad: true });
    expect(classifyChangedPaths(["scripts/mirror-shift-run-evidence.mjs"])).toMatchObject({ broad: true });
    expect(classifyChangedPaths(["README.md"]).pathOwnership[0]).toMatchObject({ classification: "non-evidence", unresolved: false });
    expect(classifyChangedPaths(["scripts/unreviewed-m7z-evidence.mjs"]).decision).toBe("UNVERIFIED");
  });
});
