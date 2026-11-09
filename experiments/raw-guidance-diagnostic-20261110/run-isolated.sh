#!/bin/bash
# Diagnostic-only wrapper. The original frozen runner and scorer are unchanged.
set -euo pipefail
base=/home/enjixiong/academics/AIAA3800-sage
if [[ $# -ne 2 ]]; then echo 'Usage: run-isolated.sh ABSOLUTE_FROZEN_SYNTHETIC_RUNNER ABSOLUTE_NEW_OUTPUT' >&2; exit 2; fi
export SAGE_SYNTHETIC_GUIDANCE_DIAGNOSTIC=0244-isolated-only
export SAGE_SYNTHETIC_GUIDANCE_TRACE_FILE="$base/runtime/raw-guidance-diagnostic-20261110/actual-run-02.jsonl"
exec /bin/bash "$base/sage/experiments/full-workflow-holdout-20261110/launch.sh" candidate-0244-raw-diagnostic-02 "$1" "$2"
