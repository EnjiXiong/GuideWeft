# First unchanged B attempt — 0.24.8

The single authorized first attempt did not pass. The unchanged frozen runner sent its original task/start request once; the isolated product rejected it with `INVALID_INPUT` before producing an actionable decision. There were zero user actions, zero completion utterances and zero submissions. No request was edited or retried, and no additional guidance, prefilling or rescue was supplied.

This is an entry-admission failure. It provides no complete-workflow acceptance evidence and no behavioral conclusion about later model guidance or the manual operator.

## Identity and runtime

- Original B freeze: `fa385873f180454e6982f6b82ceae16cbfc7cea5c68c3562d75b7ebd9013d0ff`; all 13 files retained unchanged.
- Product version: `0.24.8`; source commit supplied with the frozen candidate: `a4da4f78bd9d7135d824944f7472236878637d4f`.
- Artifact `.tgz` SHA-256: `f77810a745d8b256e7b1ea01bac35b0e812cda59d73beff5f7856d9bf105c262`.
- `package.json` SHA-256: `9870f4c36b1559c28efe50f4c963f0ee71c1146e834df0e643e5d43044bbac87`.
- Host SHA-256: `0f047e11e8a80e206ef92302e05007f22a217d24952955f41f89884d939b3aa8`.
- Before/after fixed-file runtime attestation is unchanged. Node is 24.22.1 and the LLM package is 0.2.1-rc.3. This covers the selected files, versions and matching resolution probe only; it is not a full dependency, provider or hermetic-execution attestation.

## Counts and reading audit

Explicit runtime counter snapshots before and after the rejected request, plus the passive observer, report intent 0, guidance 0, repair 0, factCheck 0 and total 0. These are runtime-accepted stream-entry attempts, not HTTP requests or billed calls. The count is grounded in those explicit snapshots, not in the absence of decisions. Provider-call count remains unknown. The original runner summary is retained without rewriting its `modelCalls: unknown` field; the narrower accepted-attempt evidence is reconciled separately.

No actual reading action occurred, so the additional semantic repeat-reading audit is not applicable. The original B read key includes instruction text and review-item/source identifiers, which may allow wording-only or identifier-only changes to look new. That limitation remains disclosed and untested here; zero reads is not a usability pass.

## Preservation and cleanup

The failed first attempt, initial task/guide, rejection, before/after failure state, raw original summary, candidate identity, runtime receipts and passive count audit remain preserved. Only this attempt's isolated runtime path and candidate working directory were inspected during cleanup; no matching live process remained. Production/PBMS was not accessed. The candidate archive and original evaluator were not changed.

Case contents and answers remain withheld from the root/implementation agents. The request-shape receipt provides only field types and lengths for admission diagnosis.
