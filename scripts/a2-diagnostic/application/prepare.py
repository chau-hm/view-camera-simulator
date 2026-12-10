"""Run only in a disposable checkout at the evidence SHA. Alters two capture producer
scripts only. The public app and original acceptance/evaluation are unmodified."""
import subprocess as sp,sys,pathlib,json,hashlib
root=pathlib.Path(sys.argv[1]).resolve(); base=pathlib.Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
def rep(s,a,b):
 assert s.count(a)==1, a
 return s.replace(a,b)
if sp.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()!='08ca50f1f30d9c3c97debe5f4c1eb2a8e95b010a':raise ValueError('wrong source')
a2=root/'scripts/ground-glass-a2'
d=(base/'probe.txt').read_text()
f=a2/'instrumentation.mjs';s=f.read_text();assert sha(s.encode())=='a514ca01df38cd52b83406f6ea0a7625ee8c0d09cc741f9395bfbbf9596de9bc'
s=rep(s,'  const instrumented=instrumentRenderer',"""  tap=injectUnique(tap,'        const numericValues = [];',"""+json.dumps(d+'\n        const numericValues = [];')+""");
  tap=injectUnique(tap,'          tag:auditRequest.tag,','          stripDiagnostic, tag:auditRequest.tag,');
  const instrumented=instrumentRenderer""");f.write_text(s)
f=a2/'capture-tilted.mjs';s=f.read_text();assert sha(s.encode())=='cad6f6085ffd60304bee73a6d35e4523ccae7cbe0e097f2566931e598d73e19f'
s=rep(s,"if(useLinuxSwiftShader&&process.platform!=='linux')throw Error('A2_CURRENT_SOFTWARE_WEBGL=1 is supported only on Linux');","if(!useLinuxSwiftShader) throw Error('diagnostic requires explicit ANGLE SwiftShader flag');")
s=rep(s,"JSON.stringify(useLinuxSwiftShader?'linux-swiftshader-webgl2':'host-default-webgl2')","JSON.stringify(process.platform+'-swiftshader-webgl2-investigation-only')")
s=rep(s,'const requiredTags=[',"""script=injectUnique(script,'}else if(variant==="final-historical"){','}else if(false){ // investigation: only four matched tilted observations');
script=injectUnique(script,'    if(depth)await writeFile',`    if(data.stripDiagnostic){
      if (data.stripDiagnostic.requestId!==data.request.requestId) throw Error("strip request mismatch");
      for (const [k,b] of Object.entries(data.stripDiagnostic.maps)) {
        const raw=Buffer.from(b,"base64"); if(raw.length!==data.width*data.height*4) throw Error("invalid full map "+k);
        const dest=path("probe-"+k+".rgba.gz"); await writeFile(dest,gzipSync(raw));
        data.stripDiagnostic.maps[k]={basename:dest.split("/").at(-1),sha256Uncompressed:createHash("sha256").update(raw).digest("hex")};
      }
    }
    if(depth)await writeFile`);
const requiredTags=[""")
f.write_text(s)
print('Nonqualifying probe installed; two modified producers. Diagnostic hashes:',sha((a2/'instrumentation.mjs').read_bytes()),sha(f.read_bytes()))
