# First held-out complete-workflow attempt: 0.24.1

**Result: failed at task startup, before the first operator action.** The original frozen runner received HTTP 409 `STALE_TARGET` from `task/start` and stopped. This attempt does not establish complete-flow success, accurate handling of all seven fields, or a user-friendly endpoint. Its failure is retained; no amended prompt, manual navigation, rescued continuation or replacement result was used.

## Provenance

| Item | Value |
|---|---|
| Candidate | 0.24.1 |
| Source commit | `95136e497b9439c6c9d2d19017431c994735ad82` |
| Compiled host | `host-runtime-0abca9ce64cf.mjs` |
| Host SHA-256 | `0abca9ce64cf08a8814b2409c48fe9554ed4f3eded3ac19aba72f7e809b4c501` |
| Release archive SHA-256 | `8f41985b64ab963c8c5710578536c960d3d8b590260fcec1b88662d0c8369cda` |
| Installed package.json SHA-256 | `daeea7606533700b97ab2ac7e0066f65801233f8f0a20a36e2c8b789da652675` |
| Evaluation freeze SHA-256 | `ed9a6b5cbe973cef80f584b77f75dfde92cdd8586688a6a1018556cba0367722` |

The 13 pre-inference evaluation files still match the original freeze. The release builder used `packageSha256` for the `.tgz` archive; the frozen runner uses that key for the installed `package.json`. Before inference, these meanings were reconciled in a separate candidate manifest, preserving the original builder metadata. The archive's `package.json` and compiled host were verified byte-for-byte against the installed files. This was a provenance correction, not a product, fixture or scoring change; `preflight-0241.json` records it.

## Original attempt

The original goal, facts and guide were supplied once to the isolated SAGE instance. `task/start` returned `STALE_TARGET` before control reached the observer/decision loop. The frozen runner's existing exception path recorded the error, reset the isolated task and closed the fixture/observer. Its launcher stopped the isolated Harness and headless browser.

| Observation | Retained result |
|---|---|
| Initial tasks sent | 1 |
| Completion acknowledgements | 0 |
| Operator actions | 0 |
| Decision records | 0 |
| Startup response | HTTP 409, `STALE_TARGET` |
| Independently observed final form state | Unavailable |
| State correctness score | Not observed; no field score fabricated |
| User executability | Failed to start the guided workflow |
| Overall complete-flow acceptance | Not passed |
| Model request count | Unknown from retained logs |

Zero decision records must not be interpreted as zero model calls. The retained private host log only contains startup/provider-listing information; the frozen runner does not record guidance state or an inference counter when `task/start` throws. It also discards the server's detailed error message in favour of the error code. Consequently, the original exact branch and number of model requests cannot be reconstructed from this attempt alone.

The runner has no startup-error continuation branch. Sending a fresh prompt or adding a recovery branch after this failure would change the protocol. No such recovery was performed. This stop is an exception result, not a task time limit, turn limit or retry budget.

The original `replay.mjs` was executed against the retained output. It reports `ENOENT` for `decisions.jsonl`, as expected for this exception path. `replay-first-0241.json` records that limitation. No synthetic decision rows or successful summary were inserted to make replay pass.

## Separate model-free diagnosis

After retaining the failed first attempt, a separate disposable browser exercised the original product's observation and menu-expansion functions. The four imported source files were compared byte-for-byte to the frozen source commit before execution. This diagnostic made zero model calls and did not modify the original fixture, runner or scorer.

The current observer exposed an enabled, visible button with `aria-expanded="false"` and `aria-controls` as an expandable target. Its associated plain container held links but did not have a `nav`, `menu` or `tree` role/structure. General exploration skipped that container and returned `done:true`. Targeted exploration of that same observed target returned `error:'stale_menu'` before dispatching a click. The document URL and epoch stayed identical, the disclosure stayed closed, and the synthetic server recorded zero change events and zero submissions.

This proves a generic inconsistency: a stable disclosure can be offered as an expandable target, then rejected by the narrower automatic-expansion policy as though it were stale. In the frozen product, `chrome-carrier.mjs` turns that result into `STALE_TARGET`; `task-flow.mjs` automatically attempts expansion for the proposed collapsed control and propagates the failure instead of retaining an ordinary manual cue. This is a supported explanation for the startup failure, **not** a claim that the incomplete original trace conclusively identifies the branch.

The diagnosis concerns a supported/unsupported-operation distinction. It does not justify disabling stale-target checks, broadening automatic clicks to arbitrary controls, or pretending that an uncertain dispatched action was never performed. A future generic fix can distinguish a safe pre-dispatch refusal from a changed page and retain useful manual guidance. The diagnostic's first disposable-browser launch encountered a normal initial-origin load race; only that separate diagnostic script's startup wait was corrected, after which the mechanical reproduction succeeded. This did not rerun the original acceptance or alter a frozen evaluation file.

## Scope and cleanup

All execution used the separate candidate release, isolated Harness, loopback fixture and disposable headless browser. No real PBMS page or production Chrome connection was used. The original attempt's independent final server state was not retained, so its total submission count is not asserted from missing records; the scripted operator executed no actions. The separate diagnostic did retain and verify zero synthetic submissions.

Cleanup verified that no process remained under the candidate Harness or its uniquely created browser profile. That temporary profile was removed after checking its ownership/path and that no matching process remained. Separate diagnostic profiles were removed by their own cleanup paths. No production service was restarted or changed. See `cleanup-first-0241.json`.

This case was new before the first attempt. Its failure mechanism is now being used to guide a general repair, so any subsequent run on it is a **regression test after repair**, not a fresh unseen generalisation result. A future independent holdout should be authored by another evaluator. These scripted results also provide no subjective satisfaction evidence and must not be described as a user study.

## Retained evidence

- `freeze.json`, `PREFLIGHT.json`: original evaluation hashes and model-free preflight.
- `results-first-0241/provenance.json`: exact candidate used by the original runner.
- `results-first-0241/turns.jsonl`: one original task; no later hints.
- `results-first-0241/infrastructure-errors.jsonl`: original error, unchanged. The filename is the runner's generic exception sink; it does not classify this as an infrastructure-only failure.
- `first-attempt-status.json`, `replay-first-0241.json`: explicit failed status and unscoreable replay boundary.
- `diagnose-first-0241.mjs`, `diagnosis-first-0241.json`: separate no-model reproduction with source hashes and structural evidence.
- `cleanup-first-0241.json`: isolation cleanup receipt.

Private bridge tokens, raw host logs and disposable browser profiles are excluded from committed evidence.
