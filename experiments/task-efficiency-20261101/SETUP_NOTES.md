# Development-only setup record

All adaptations below preceded the first grounding test-set request. Development
uses a separate three-control page and two queries; no scored label was used to
choose a prompt, precision setting or parser change.

- The released 1.5-10B checkpoint is about 20 GB in BF16 and exceeds the 16 GB
  desktop GPU's practical full-precision capacity. The declared experiment uses
  bitsandbytes NF4 double quantization for language linear layers, BF16 compute,
  BF16 visual towers/projectors/region encoder and output head, batch size one,
  SDPA and PyTorch's fallback linear attention. It does not reproduce the authors'
  full-precision or optimized-kernel latency claims.
- Official model weights passed the SHA-256 in the protocol. Slow package
  transport was replaced by verified official PyPI wheels transferred to the
  desktop and installed offline into a dedicated environment. The SAGE and
  speech environments were not changed.
- Development smoke attempt 1 stopped at the adapter's precision assertion:
  Transformers 5.13's module exclusions match full-name prefixes; the initial
  short names did not exclude nested visual layers. The assertion prevented
  inference with an inaccurately declared precision configuration. The adapter
  was corrected to use `model.vision_tower`, `model.mm_projector`, and
  `model.object_vp_extractor` prefixes (including auxiliary modules). No formal
  trial ran under the incorrect configuration.
- The scorer checks raw object tokens as well as the official parsed boxes. A
  second/out-of-range object token cannot disappear in the official parser and
  turn a malformed response into a correct single-target call. Empty output is
  not credited as an absent target. These checks were developed before any
  scored inference.

The precise successful environment and smoke measurements are retained in
`environment-vlx.json`. Failed setup traces remain in the ignored runtime folder;
this public record contains only the reproducibility-relevant failure categories.
