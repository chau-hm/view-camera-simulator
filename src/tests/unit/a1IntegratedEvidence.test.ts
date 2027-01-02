import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { A1_RETAINED_SOURCE_COMMIT, validateA1IntegratedEvidence, verifyA1CurrentEvaluators, verifyA1HistoricalSources } from "../../../scripts/validate-a1-retained-evidence.mjs";

const source=resolve("docs/architecture/environment-readiness/a1-evidence/current");
const temporary:string[]=[];
const fixture=()=>{const root=mkdtempSync(join(tmpdir(),"a1-integrated-"));temporary.push(root);cpSync(source,root,{recursive:true});return root;};
const json=(root:string,name:string)=>JSON.parse(readFileSync(join(root,name),"utf8"));
const digest=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
const update=(root:string,name:string,value:unknown,record:ReturnType<typeof json>)=>{const data=Buffer.from(JSON.stringify(value));writeFileSync(join(root,name),data);record.files[name]=digest(data);};
afterEach(()=>temporary.splice(0).forEach(root=>rmSync(root,{recursive:true,force:true})));

describe("A1 retained source preparation for ordinary tests",()=>{
  it.each([
    { name:"offline local run", ci:"", present:false, fail:false, fetch:false, success:true },
    { name:"CI with source present", ci:"true", present:true, fail:false, fetch:false, success:true },
    { name:"shallow CI", ci:"true", present:false, fail:false, fetch:true, success:true },
    { name:"unavailable source", ci:"true", present:false, fail:true, fetch:true, success:false },
  ])("handles $name without weakening provenance",({ci,present,fail,fetch,success})=>{
    const root=mkdtempSync(join(tmpdir(),"a1-source-prepare-"));temporary.push(root);
    const trace=join(root,"trace"),marker=join(root,"present");
    if(present)writeFileSync(marker,"");
    const git=join(root,"git"),vitest=join(root,"vitest");
    writeFileSync(git,`#!/bin/sh\nprintf 'git %s\\n' "$*" >> "$A1_TEST_TRACE"\ncase "$1" in\ncat-file) test -f "$A1_TEST_MARKER";;\nfetch) if [ "$A1_TEST_FAIL" = 1 ]; then exit 1; fi; : > "$A1_TEST_MARKER";;\nrev-parse) printf 'false\\n';;\n*) exit 1;;\nesac\n`);
    writeFileSync(vitest,`#!/bin/sh\nprintf 'vitest\\n' >> "$A1_TEST_TRACE"\n`);
    chmodSync(git,0o755);chmodSync(vitest,0o755);
    // Isolate the A1 subprocess fixture from the independent A2 preflight.
    mkdirSync(join(root, "scripts/ground-glass-a2"), { recursive: true });
    writeFileSync(join(root, "scripts/ground-glass-a2/historical-profile.mjs"), "");
    cpSync("scripts/fetch-m7k-execution-source.mjs", join(root, "scripts/fetch-m7k-execution-source.mjs"));
    const result=spawnSync(process.execPath,[resolve("scripts/test.mjs"),"--run"],{cwd:root,env:{...process.env,CI:ci,PATH:`${root}:${process.env.PATH}`,A1_TEST_TRACE:trace,A1_TEST_MARKER:marker,A1_TEST_FAIL:fail?"1":"0"},encoding:"utf8"});
    const log=readFileSync(trace,"utf8");
    expect(log.includes("git fetch ")).toBe(fetch);
    expect(log.includes("vitest\n")).toBe(success);
    expect(result.status===0).toBe(success);
  });
});

const rendererInputs = [
  "src/render/groundGlassRttResources.ts",
  "src/render/groundGlassDofShaders.ts",
  "src/render/groundGlassShaderBindings.ts",
  "src/render/groundGlassDofRenderState.ts",
];

function producerCheckout() {
  const root = mkdtempSync(join(tmpdir(), "a1-producer-"));
  temporary.push(root);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q");
  for (const path of [...Object.keys(json(source, "record.json").sourcePins), "scripts/ground-glass-a1/assess-d6.mjs"]) {
    if (path === "src/render/GroundGlassRTT.tsx" || path === "src/render/groundGlassDofShaderSources.ts") continue;
    // Seed these files from the pin so the tests also work after a real renderer change.
    const bytes = rendererInputs.includes(path) || path === "package-lock.json"
      ? execFileSync("git", ["show", `${A1_RETAINED_SOURCE_COMMIT}:${path}`])
      : readFileSync(path);
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  }
  const useHistory = () => {
    const objects = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-path", "objects"]);
    writeFileSync(join(root, ".git/objects/info/alternates"), objects);
  };
  // Isolate the checkout without changing the test runner's working directory.
  const replay = (record = "record.json") => {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import { validateA1IntegratedEvidence } from ${JSON.stringify(resolve("scripts/validate-a1-retained-evidence.mjs"))};
      import { readFileSync } from "node:fs";
      const record = JSON.parse(readFileSync(${JSON.stringify(join(source, record))}, "utf8"));
      console.log(JSON.stringify(await validateA1IntegratedEvidence(${JSON.stringify(source)}, record)));
    `], { cwd: root, encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr);
    return JSON.parse(result.stdout);
  };
  return { root, git, useHistory, replay };
}

describe("A1 historical renderer inputs", () => {
  it.each(rendererInputs)("preserves the F1 checkpoint and full decision after %s advances", (path) => {
    const { root, useHistory, replay } = producerCheckout();
    useHistory();
    writeFileSync(join(root, path), "export const nextRenderer = true;\n");
    for (const record of ["record-f1.json", "record.json"]) {
      expect(replay(record)).toMatchObject({ integrity: "PASS", contracts: json(source, record).contracts });
    }
  });

  it("uses matching checkout bytes and recovers a missing file only from the retained revision", () => {
    const { root, git, useHistory, replay } = producerCheckout();
    // Provide the required historical package but no historical renderer tree.
    for (const [type, suffix] of [["blob", ":.gitattributes"], ["blob", ":package.json"], ["blob", ":package-lock.json"], ["tree", "^{tree}"], ["commit", ""]]) {
      const input = execFileSync("git", ["cat-file", type, A1_RETAINED_SOURCE_COMMIT + suffix]);
      execFileSync("git", ["hash-object", "-w", "-t", type, "--stdin"], { cwd: root, input });
    }
    const path = rendererInputs[0];
    git("add", path, "package.json");
    git("-c", "user.name=A1 test", "-c", "user.email=a1@example.invalid", "commit", "-qm", "unrelated matching copy");
    const partial = () => replay("record-f1.json");
    expect(partial().qualification).toBe("PARTIAL");
    rmSync(join(root, path));
    expect(partial).toThrow(`A1 historical source unavailable: ${path}`);
    // Even a matching replacement commit cannot supply the missing tree.
    git("replace", A1_RETAINED_SOURCE_COMMIT, "HEAD");
    expect(partial).toThrow(`A1 historical source unavailable: ${path}`);
    useHistory();
    expect(partial().qualification).toBe("PARTIAL");
  });

  it("keeps both producer files fixed while admitting only a committed matched Router patch for A1 replay", () => {
    const { root, git, useHistory, replay } = producerCheckout();
    useHistory();
    // Inert synthetic lock bytes only. The test uses the existing evaluator,
    // never installs these entries and grants no trust to a package revision.
    const lock = JSON.parse(execFileSync("git", ["show", A1_RETAINED_SOURCE_COMMIT + ":package-lock.json"], { encoding: "utf8" }));
    // D3 retained registry metadata. This is not a resolver output.
    const version = "7.18.8";
    for (const [name, integrity] of Object.entries({
      "react-router": "sha512-LnPnMZTy6gMR7HWjFAC30coppvwdLOfLgjG0qCkagWg5lc6mwlZngf1UxIW4iONj/DM91q+uttSr4w298Jytsw==",
      "react-router-dom": "sha512-tBoMzcF25ShzymD2MtGwU7DZ08PXebgwGbHXS2VZS13Y0Ghm0K0cKxire4/WFaPxcZlpNFJNpa4byabt6l1sAQ==",
    })) {
      Object.assign(lock.packages["node_modules/" + name], {
        version, resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`, integrity,
      });
    }
    const router = lock.packages["node_modules/react-router"];
    router.peerDependencies = { "@types/react": ">=18", ...router.peerDependencies };
    router.peerDependenciesMeta = { "@types/react": { optional: true }, ...router.peerDependenciesMeta };
    lock.packages["node_modules/react-router-dom"].dependencies["react-router"] = version;
    const save = (data: unknown) => writeFileSync(join(root, "package-lock.json"), JSON.stringify(data));
    const commit = () => {
      git("add", "package.json", "package-lock.json");
      git("-c", "user.name=A1 test", "-c", "user.email=a1@example.invalid", "commit", "-qm", "inert lock fixture");
    };
    save(lock);
    commit();
    expect(replay()).toMatchObject({ integrity: "PASS", qualification: "QUALIFIED" });
    writeFileSync(join(root, "package-lock.json"), JSON.stringify(lock) + "\n");
    expect(replay).toThrow("A1 historical source mismatch: package-lock.json");
    for (const change of ["edge", "version", "host", "integrity", "three", "install", "peer"]) {
      const next = structuredClone(lock);
      const dom = next.packages["node_modules/react-router-dom"];
      if (change === "edge") dom.dependencies["react-router"] = "7.18.1";
      if (change === "version") dom.version = "7.18.1";
      if (change === "host") dom.resolved = "https://example.invalid/wrong.tgz";
      if (change === "integrity") dom.integrity = "missing";
      if (change === "three") next.packages["node_modules/three"].version = "0.188.0";
      if (change === "install") dom.hasInstallScript = true;
      if (change === "peer") next.packages["node_modules/react-router"].peerDependenciesMeta["@types/react"].optional = false;
      save(next);
      commit();
      expect(replay, change).toThrow("A1 evaluator source mismatch: package-lock.json");
    }
  });

  it("rejects historical renderer bytes that do not match the original digest", () => {
    const path = rendererInputs[0];
    const pins = json(source, "record.json").sourcePins;
    expect(() => verifyA1HistoricalSources({ [path]: pins[rendererInputs[1]] }))
      .toThrow(`A1 historical source mismatch: ${path}`);
  });

  it.each([
    ["scripts/ground-glass-a1/capture.mjs", "integrated source mismatch"],
    ["package.json", "A1 evaluator source mismatch"],
  ])("does not recover changes to %s", (path, reason) => {
    const { root, useHistory, replay } = producerCheckout();
    useHistory();
    writeFileSync(join(root, path), "{}");
    expect(replay).toThrow(`${reason}: ${path}`);
  });

  it("rejects a corrupt retained archive even with matching Git history", async () => {
    const root = fixture();
    writeFileSync(join(root, "capture-source/GroundGlassRTT.tsx.gz"), "not gzip");
    await expect(validateA1IntegratedEvidence(root)).rejects.toThrow(/integrated retained source unavailable/);
  });
});

describe("A1 integrated partial retained evidence",()=>{
  it("fails closed on missing historical source objects, missing paths and wrong historical digests",()=>{
    const renderer="src/render/GroundGlassRTT.tsx";
    const expected={ [renderer]: json(source,"record-f1.json").sourcePins[renderer] };
    expect(()=>verifyA1HistoricalSources(expected)).not.toThrow();
    expect(()=>verifyA1HistoricalSources(expected,{revision:"0".repeat(40)})).toThrow(/historical source unavailable/);
    expect(()=>verifyA1HistoricalSources({"missing/renderer.tsx":"0".repeat(64)})).toThrow(/historical source unavailable/);
    expect(()=>verifyA1HistoricalSources({[renderer]:"0".repeat(64)},{revision:A1_RETAINED_SOURCE_COMMIT})).toThrow(/historical source mismatch/);
  });
  it("verifies the retained revision independently of later checkout changes",()=>{
    const root=mkdtempSync(join(tmpdir(),"a1-source-history-"));temporary.push(root);
    const git=(...args:string[])=>execFileSync("git",args,{cwd:root,stdio:"pipe"});
    git("init","-q");
    const path=join(root,"renderer.ts"),original=Buffer.from("retained renderer\n");
    writeFileSync(path,original);git("add","renderer.ts");
    git("-c","user.name=A1 test","-c","user.email=a1@example.invalid","commit","-qm","retained source");
    const revision=git("rev-parse","HEAD").toString().trim();
    writeFileSync(path,"new renderer\n");
    expect(()=>verifyA1HistoricalSources({"renderer.ts":digest(original)},{cwd:root,revision})).not.toThrow();
  });
  it("fails closed if an executed evaluator is missing or changes",()=>{
    const root=mkdtempSync(join(tmpdir(),"a1-evaluator-"));temporary.push(root);
    const file=join(root,"assess-d6.mjs"),original=Buffer.from("original evaluator\n"),pins={"assess-d6.mjs":digest(original)};
    expect(()=>verifyA1CurrentEvaluators(pins,{cwd:root})).toThrow(/evaluator source unavailable/);
    writeFileSync(file,original);expect(()=>verifyA1CurrentEvaluators(pins,{cwd:root})).not.toThrow();
    writeFileSync(file,"changed evaluator\n");expect(()=>verifyA1CurrentEvaluators(pins,{cwd:root})).toThrow(/evaluator source mismatch/);
  });
  it("rederives D1–D5 and refuses to call the incomplete D6 full qualification",async()=>{
    const result=await validateA1IntegratedEvidence(source,json(source,"record-f1.json"));
    expect(result).toMatchObject({integrity:"PASS",qualification:"PARTIAL",contracts:{D1:"QUALIFIED",D2:"QUALIFIED",D3:"QUALIFIED",D4:"QUALIFIED",D5:"QUALIFIED",D6:"PARTIAL"}});
    const record=json(source,"record-f1.json");record.decision="QUALIFIED";
    await expect(validateA1IntegratedEvidence(source,record)).rejects.toThrow();
  });
  it("rejects missing, malformed and changed evidence",async()=>{
    const root=fixture(),record=json(root,"record-f1.json");rmSync(join(root,"frames.json"));await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow();
    writeFileSync(join(root,"frames.json"),"{}");await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/digest/);
    record.files["frames.json"]=digest(Buffer.from("{}"));await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow();
  });
  it("rejects substituted capture or producer identities",async()=>{
    const record=json(source,"record-f1.json");record.captureCommit="0".repeat(40);await expect(validateA1IntegratedEvidence(source,record)).rejects.toThrow(/provenance/);
    record.captureCommit="bf923e4144b1baac9a53d529fc372655f3e66280";record.sourcePins["scripts/ground-glass-a1/capture.mjs"]="0".repeat(64);await expect(validateA1IntegratedEvidence(source,record)).rejects.toThrow(/identity/);
  });
  it.each(["record-f1.json", "record.json"])("rejects contradictory per-observation identities and fixed reference in %s",async(recordName)=>{
    const root=fixture(),record=json(root,recordName);
    const rejectMutation=async(mutate:(sessions:ReturnType<typeof json>)=>void,reason:RegExp)=>{
      const sessions=json(source,"frames.json");mutate(sessions);
      update(root,"frames.json",sessions,record);
      await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(reason);
    };
    await rejectMutation(s=>{s[1]["control-bypass"].observation.producerDigests["assess.mjs"]="0".repeat(64);},/observation producer identity/);
    await rejectMutation(s=>{delete s[2]["control-physical-orientation"].observation.producerDigests["rtt-tap.txt"];},/observation producer identity/);
    await rejectMutation(s=>{for(const session of s)for(const {observation:o} of Object.values(session) as {observation:{cameraState:{frontTiltDeg:number}}}[])o.cameraState.frontTiltDeg=5;},/stress-reference metadata/);
    await rejectMutation(s=>{s[0]["stress-1"].observation.acceptedUi["data-actual-execution-api"]="webgpu";},/stress-reference metadata/);
  });
  it("rejects stale sampled pixels with otherwise current completion and a recomputed record digest",async()=>{
    const root=fixture(),record=json(root,"record-f1.json"),sessions=json(root,"frames.json");
    sessions[0]["control-next-request"].readbacks.final.sample=sessions[0]["control-previous-request"].readbacks.final.sample;
    update(root,"frames.json",sessions,record);await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/pixel provenance/);
  });
  it("rejects contradictory optical summaries even with a recomputed digest",async()=>{
    const root=fixture(),record=json(root,"record-f1.json"),optical=json(root,"optical.json");
    optical.opticalMeasurements.candidate=optical.opticalMeasurements.excessiveBlur;
    update(root,"optical.json",optical,record);await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/contradicts pixels/);
  });
  it("rejects the actual excessive-footprint output offered as a candidate",async()=>{
    const root=fixture(),record=json(root,"record-f1.json"),optical=json(root,"optical.json");
    for (const kind of ["output","coc"]) {
      const sourceFile=`${kind}-excessiveBlur.rgba.gz`,candidateFile=`${kind}-candidate.rgba.gz`;
      const bytes=readFileSync(join(root,"optical",sourceFile));
      writeFileSync(join(root,"optical",candidateFile),bytes);
      record.files[`optical/${candidateFile}`]=digest(bytes);
      optical.files[candidateFile]=optical.files[sourceFile];
    }
    optical.opticalMeasurements.candidate=optical.opticalMeasurements.excessiveBlur;
    update(root,"optical.json",optical,record);
    await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/optical acceptance controls/);
  });
  it("rejects wrong orientation despite matching readback hashes and current identity",async()=>{
    const root=fixture(),record=json(root,"record-f1.json"),sessions=json(root,"frames.json"),raw=sessions[0]["control-physical-orientation"],upright=sessions[0]["control-next-request"];
    raw.readbacks.final=upright.readbacks.final;raw.observation.pixelProvenance.final={...upright.observation.pixelProvenance.final,frameId:raw.observation.frameId};
    update(root,"frames.json",sessions,record);await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/orientation/);
  });
  it("rejects duplicated observations and invalid typed preparation",async()=>{
    const root=fixture(),record=json(root,"record-f1.json"),sessions=json(root,"frames.json");sessions[1]=sessions[0];
    update(root,"frames.json",sessions,record);await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/duplicate/);
    const fresh=json(source,"frames.json");fresh[0]["stress-1"].observation.preparation.optics.focalLengthMm=null;
    update(root,"frames.json",fresh,record);await expect(validateA1IntegratedEvidence(root,record)).rejects.toThrow(/frame contract/);
  });
});
