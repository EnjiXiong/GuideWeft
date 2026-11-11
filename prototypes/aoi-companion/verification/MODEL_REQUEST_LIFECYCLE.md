# Single-use prepared model requests

The current installed Harness exposes single-use prepared requests. Reusing a handle raises INVALID_PREPARED_CALL synchronously before the adapter runs. SAGE's earlier format-repair path reused its first handle. Independent zero-network probes reproduce that contract using both the installed compiled SDK and the same TypeScript loader/configuration path used by the CLI. A fresh preparation with the original configuration permits the next adapter invocation.

This proves a defect against the currently installed contract. Earlier runs did not retain an at-the-time Harness implementation hash, so it does not retroactively establish the cause of every historical MODEL_ERROR. The 0.24.7 original records and their counting clarification remain unchanged.

## Change in 0.24.8

Each guidance attempt, including the existing single format repair, uses a distinct prepared handle. The original route, resolved controls and session evidence/history are preserved; configuration drift is refused before opening the repair stream. There is no additional repair, provider change, token-budget increase or relaxation of mode/source/target/final completion validation. Stream collection and terminal acceptance semantics are unchanged.

Stream creation and collection are separately observable. The SDK code INVALID_PREPARED_CALL is an explicit diagnostic allowlist member; arbitrary SDK strings and response/error text remain excluded. Existing task-preserving holds and ordinary fresh continuation remain in force.

## Counting definition

From this version, guidance, repair, fact-check and intention counters count runtime-accepted stream invocation attempts. A synchronous rejection counts zero. An accepted call whose asynchronous iteration later fails counts one. Acceptance does not prove that an HTTP request reached the provider or that it was billed. Diagnostic events are not calls.

The earlier 0.24.7 total of nine is retained as eight guidance plus one repair stream-entry attempt. Its old dispatched flag was recorded before calling the SDK and does not prove acceptance. Do not silently relabel that historical value or directly compare the two units as an efficiency improvement.

## Software evidence and runtime evidence

Source: a4da4f78bd9d7135d824944f7472236878637d4f. The checkout passed 400/400 software checks with zero skips and 16 HUD checks. Independent review passed 27 targeted checks and a separate source-loader SDK probe. The immutable source initially passed 396 tests while four SDK integration tests skipped because its relocated directory could not discover the installation. With SAGE_HARNESS_ROOT explicitly set, the same immutable source passed all 400 with zero skips. Both logs are retained; the package bytes were not changed.

The probes distinguish returned stream creation from adapter execution: the first accepted stream had not yet invoked the adapter until iteration, reuse failed without another adapter invocation, and a fresh handle allowed a second invocation. They use a FakeAdapter and make no real model/network/browser calls.

New full runs additionally record selected runtime entry/configuration/source/compiled hashes and versions before and after execution. That is a bounded runtime attestation, not a claim to freeze every dependency, observe every actual import or reconstruct prior runs. Actual complete-flow and real-PBMS acceptance are reported separately. Creation was already tested and is retained.
