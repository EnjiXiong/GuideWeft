#!/usr/bin/env bash
set -euo pipefail
: "${SAGE_HARNESS_SOURCE:?Set SAGE_HARNESS_SOURCE to a built official deepseek-harness checkout}"
: "${DSH_HOME:?Set DSH_HOME to a private runtime directory outside this repository}"
sage_plugin_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
export TSX_TSCONFIG_PATH="$SAGE_HARNESS_SOURCE/tsconfig.json"
export DSH_TELEMETRY_MODE="${DSH_TELEMETRY_MODE:-DISABLED}"
if [[ $# -eq 0 ]]; then
  sage_browser_patch="$sage_plugin_root/linux/browser.yml"
  if [[ "${SAGE_BROWSER_ATTACHED:-0}" == 1 ]]; then
    : "${SAGE_CHROME_CONFIG:?Set SAGE_CHROME_CONFIG using scripts/configure-attached-chrome.mjs}"
    sage_browser_patch="$sage_plugin_root/linux/browser-attached.yml"
  fi
  set -- web --patch "$sage_browser_patch" --host 127.0.0.1 --port 3080
fi
exec node --import "$SAGE_HARNESS_SOURCE/node_modules/tsx/dist/esm/index.mjs" "$SAGE_HARNESS_SOURCE/apps/cli/src/bin.ts" "$@"
