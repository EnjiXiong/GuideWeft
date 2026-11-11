# Fixed-file runtime attestation

This small collector records a selected set of runtime files and a zero-model module-resolution probe before and after a **new** run. It does not start Harness, import the LLM module, read provider settings, inspect process arguments or environment secrets, or call a model.

It hashes the fixed dsh wrapper, CLI source entry, TSX loader/package, root and base TypeScript configs, LLM source entry, compiled LLM entry, LLM package manifest and the Node executable. Package versions and Node version/platform/architecture are retained. Published paths are project-relative logical identifiers.

The resolution probe runs import.meta.resolve with the same TSX loader and selected config as the fixed wrapper, using Harness root as the resolution origin. It confirms that this probe resolves the LLM package to its source entry; it is not a trace of imports actually loaded by the CLI. The compiled entry is hashed for comparison, without claiming it is active.

The collector runs under the Node version selected by the dsh wrapper. It passes only a minimal PATH, the explicit TSX config and disabled telemetry to the resolution child. No credential configuration or arbitrary child error text is recorded.

Example, from the checkout with the selected Node executable:

```sh
node experiments/runtime-attestation-20261110/capture-runtime.mjs capture BEFORE.json run-028 before
# Run the separately authorized isolated workflow.
node experiments/runtime-attestation-20261110/capture-runtime.mjs capture AFTER.json run-028 after
node experiments/runtime-attestation-20261110/capture-runtime.mjs compare BEFORE.json AFTER.json COMPARISON.json
```

Outputs must be new files. The comparison requires matching run identifiers and before/after roles. It checks the collector identity, Node metadata, package versions, listed file hashes and resolution result. Its beforeSha256 and afterSha256 identify the compact JSON serialization of the receipts, not the formatted output-file bytes.

Equal receipts only establish equality of those selected observations at the two captures. They do not rule out intervening changes, cover all transitive dependencies, establish complete hermetic execution, prove provider/HTTP/billing activity, or supply missing execution-time evidence for an old run.

SELF-CHECK-BEFORE.json, SELF-CHECK-AFTER.json and SELF-CHECK-COMPARISON.json are a collector-only self-check. They are not the before/after attestation for a formal 0.24.8 workflow. They resolved the source entry, matched the known wrapper/source/compiled hashes and recorded LLM version 0.2.1-rc.3 and Node v24.22.1 with zero model calls. The three pure comparator checks also passed.
