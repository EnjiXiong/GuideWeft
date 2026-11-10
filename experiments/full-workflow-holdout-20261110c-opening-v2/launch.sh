#!/bin/bash
set -euo pipefail
base=/home/enjixiong/academics/AIAA3800-sage
nodebin=/home/enjixiong/.nvm/versions/node/v24.22.1/bin
export PATH="$nodebin:$base/runtime/tooling/node_modules/.bin:$PATH"
here=$(cd -- "$(dirname -- "$0")" && pwd)
artifact=$(realpath -- "${1:?Pass the exact final candidate tgz}")
output=$(realpath -m -- "${2:?Pass a fresh output directory}")
expected=${3:?Pass the explicitly authorized candidate version}
node "$here/verify.mjs"
test -f "$artifact"
test ! -e "$output"
umask 077
mkdir -p "$base/runtime/holdout-c-20261110"
work=$(mktemp -d "$base/runtime/holdout-c-20261110/run.XXXXXX")
mkdir "$output" "$work/candidate" "$work/browser"
candidate="$work/candidate"
tar -xzf "$artifact" -C "$candidate" --strip-components=1
cd "$candidate"
mkdir -p node_modules/@deepseek-ai
for pair in dsh-scope:core/scope dsh-mcp-client:mcp/mcp-client dsh-tool-executor-native:core/tool-executor-native; do
 ln -s "$base/deepseek-harness/packages/${pair#*:}" "node_modules/@deepseek-ai/${pair%:*}"
done
node --input-type=module - "$artifact" "$output" "$expected" "$work" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
const [artifact,out,expected,work]=process.argv.slice(2),p=JSON.parse(readFileSync('package.json'));
if(p.version!==expected)throw Error('Unexpected candidate version: '+p.version);
const host=resolve(p.exports['.']);if(!host.startsWith(process.cwd()+sep))throw Error('Host export escapes candidate');
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
writeFileSync(out+'/candidate.json',JSON.stringify({version:p.version,artifact,artifactTgzSha256:sha(artifact),packageJsonSha256:sha('package.json'),hostFile:host,hostSha256:sha(host),candidateDirectory:process.cwd(),runtimeDirectory:work},null,2)+'\n');
writeFileSync(work+'/candidate.overlay.yml','- id: sage-aoi-companion\n  disabled: true\n- insert:\n    - id: sage-holdout-c-fixture-plugin\n      name: '+JSON.stringify(host)+'\n');
writeFileSync(work+'/browser/attach.json',JSON.stringify({userDataDir:work+'/browser/profile',cli:'/home/enjixiong/academics/AIAA3800-sage/deepseek-harness/packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js'}));
JS
export SAGE_BROWSER_ATTACHED=1 SAGE_CHROME_CONFIG="$work/browser/attach.json"
/usr/bin/google-chrome --headless --window-size=1280,1100 --disable-dev-shm-usage --no-first-run --no-default-browser-check --remote-debugging-port=0 --user-data-dir="$work/browser/profile" about:blank > "$work/browser/chrome-private.log" 2>&1 & chrome=$!
harness=0
cleanup(){
 if [[ "$harness" -gt 0 ]]; then kill "$harness" 2>/dev/null || true; fi
 kill "$chrome" 2>/dev/null || true
 node --input-type=module - "$output" "$work" "$harness" "$chrome" <<'JS'
import {writeFileSync,existsSync} from 'node:fs';
const[out,work,h,c]=process.argv.slice(2),alive=pid=>{try{process.kill(Number(pid),0);return true;}catch{return false;}};
writeFileSync(out+'/cleanup-request.json',JSON.stringify({runtimeDirectory:work,harnessPid:Number(h),chromePid:Number(c),terminationRequested:true,harnessAliveImmediately:alive(h),chromeAliveImmediately:alive(c),privateHarnessLog:work+'/harness-private.log',summaryExists:existsSync(out+'/summary.json'),modelCalls:existsSync(out+'/summary.json')?'see summary.json':'unknown'},null,2)+'\n');
JS
}
trap cleanup EXIT
DISPLAY= "$base/dsh" web --patch "$base/runtime/browser.yml" --patch "$work/candidate.overlay.yml" --host 127.0.0.1 --port 0 --no-open > "$work/harness-private.log" 2>&1 & harness=$!
while [[ ! -f .runtime/bridge.json || ! -f "$work/browser/profile/DevToolsActivePort" ]]; do
 kill -0 "$harness" 2>/dev/null || { printf 'Isolated Harness stopped before readiness; private evidence at %s\n' "$work" >&2; exit 1; }
 kill -0 "$chrome" 2>/dev/null || { printf 'Disposable Chrome stopped before readiness; private evidence at %s\n' "$work" >&2; exit 1; }
 sleep .25
done
node --input-type=module - "$base/sage/prototypes/aoi-companion/.runtime/bridge.json" "$output" <<'JS'
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
const[prod,out]=process.argv.slice(2),b=JSON.parse(readFileSync('.runtime/bridge.json'));
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(b.origin).hostname))throw Error('Non-local test bridge');
if(existsSync(prod)){const p=JSON.parse(readFileSync(prod));if(p.pid===b.pid||p.origin===b.origin)throw Error('Production bridge collision');}
writeFileSync(out+'/launch-isolation.json',JSON.stringify({bridgeOrigin:b.origin,bridgePid:b.pid,bridgeFile:process.cwd()+'/.runtime/bridge.json',productionBridgeComparedWithoutConnecting:true,dynamicPorts:true},null,2)+'\n');
JS
node "$here/run.mjs" "$candidate/.runtime/bridge.json" "$work/browser/profile/DevToolsActivePort" "$output"
