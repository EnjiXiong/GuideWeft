#!/bin/bash
set -euo pipefail
d=/home/enjixiong/academics/AIAA3800-sage
pkg="$d/sage/prototypes/aoi-companion"
work="$d/runtime/continuation-0210-20261109"
release=$1
runner=$2
output=$3
candidate="$work/$release/prototypes/aoi-companion"
cd "$candidate"
export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$d/runtime/tooling/node_modules/.bin:$PATH"
umask 077
mkdir -p node_modules/@deepseek-ai
for pair in dsh-scope:core/scope dsh-mcp-client:mcp/mcp-client dsh-tool-executor-native:core/tool-executor-native; do
  ln -sfn "$d/deepseek-harness/packages/${pair#*:}" "node_modules/@deepseek-ai/${pair%:*}"
done
entry=$(node -p "require('./package.json').exports['.']")
cat > "$work/$release.overlay.yml" <<YAML
- id: sage-aoi-companion
  disabled: true
- insert:
    - id: sage-b01-fixture-plugin
      name: '$candidate/${entry#./}'
YAML
testdir=$(mktemp -d "$work/browser.XXXXXX")
chrome_config="$testdir/attach.json"
export SAGE_BROWSER_ATTACHED=1 SAGE_CHROME_CONFIG="$chrome_config"
node --input-type=module - "$testdir" "$chrome_config" "$d" <<'JS'
import {writeFileSync} from 'node:fs';
const [dir,out,base]=process.argv.slice(2);
writeFileSync(out,JSON.stringify({userDataDir:dir+'/profile',cli:base+'/deepseek-harness/packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js'}));
JS
/usr/bin/google-chrome --headless --window-size=1280,1000 --disable-dev-shm-usage --no-first-run --no-default-browser-check --remote-debugging-port=0 --user-data-dir="$testdir/profile" about:blank > "$testdir/chrome.log" 2>&1 & chrome=$!
harness=0
cleanup(){ if [[ "$harness" -gt 0 ]]; then kill "$harness" 2>/dev/null || true; fi; kill "$chrome" 2>/dev/null || true; }
trap cleanup EXIT
DISPLAY= "$d/dsh" web --patch "$d/runtime/browser.yml" --patch "$work/$release.overlay.yml" --host 127.0.0.1 --port 0 --no-open > "$work/$release-host-private.log" 2>&1 & harness=$!
for i in $(seq 1 75); do [[ -f .runtime/bridge.json && -f "$testdir/profile/DevToolsActivePort" ]] && break; kill -0 "$harness" || exit 1; sleep .4; done
test -f .runtime/bridge.json
node --input-type=module - "$pkg/.runtime/bridge.json" <<'JS'
import {readFileSync,existsSync} from 'node:fs';
const b=JSON.parse(readFileSync('.runtime/bridge.json'));if(existsSync(process.argv[2])){const p=JSON.parse(readFileSync(process.argv[2]));if(p.pid===b.pid)throw Error('test isolation failed');}
const r=await fetch(b.origin+'/api/pause',{method:'POST',headers:{'X-Sage-Token':b.token,'Content-Type':'application/json'},body:'{"paused":false}'});if(!r.ok)throw Error('test service not ready');
JS
node "$runner" .runtime/bridge.json "$testdir/profile/DevToolsActivePort" "$output"
