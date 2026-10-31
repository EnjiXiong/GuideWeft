# Vision reuse assessment

Evidence checked on 2026-10-28. Decision: reuse pretrained components before collecting personal training data. Start with a small browser baseline; use a model trained on multiple datasets as a research comparator. Training is conditional on measured failures.

## What vision must provide

Two inputs serve different purposes. Camera frames estimate a user's gaze; page DOM/screenshots identify visible regions and their content. An image-capable LLM or GUI grounding plugin solves the second problem, not the first. Likewise, a face/iris landmark detector is preprocessing, not a calibrated screen gaze estimator. Scene saliency or gaze-following datasets do not directly label which browser field a user is reading.

Background variety is useful, but the domain shift also includes illumination, glasses, face appearance, head pose, camera position, distance, resolution and display geometry. Eye crops may remove the literal background while retaining these shifts. A shared pretrained model can reduce per-user training; screen calibration and quality checks are still necessary. Avoid treating angular gaze accuracy as screen-coordinate accuracy.

## Existing components

| Candidate | Verified capability | Decision and qualification |
|---|---|---|
| [DSH Vision Toolkit](https://github.com/Anionex/dsh-vision-toolkit) | Image understanding, screenshot/OCR and GUI-related tools for Harness | Useful page-vision candidate. Does not estimate webcam gaze. Requires a compatible image provider; an existing text API credential alone is not proof of compatibility. No new provider was configured. |
| [WebEyeTrack](https://github.com/RedForestAI/WebEyeTrack) | Public browser/Python implementation with pretrained gaze model, face preprocessing and adaptation | First lightweight integration baseline. Prepared locally here, with explicit lifecycle and deliberate calibration. Generalization is not yet measured. |
| [UniGaze](https://github.com/ut-vision/UniGaze) | Released gaze models, joint-data and cross-dataset configurations, video inference and normalization code | Research comparator for transfer. Start by assessing `unigaze_b16_joint`; use a suitable cross-dataset checkpoint/protocol for genuinely unseen domains. Direction output still needs screen calibration. Not installed or benchmarked here. |
| [WebGazer](https://github.com/brownhci/WebGazer) | Established browser webcam tracking with interaction-based calibration | Optional historical baseline. Official maintenance ended on 2026-02-24; GPL licensing and runtime compatibility need consideration. |
| [EyeGestures](https://github.com/NativeSensors/EyeGestures) | Browser/desktop gaze interaction and calibration ecosystem | Alternate product route. Current V4 and older V3 instructions differ; verify a specific released API before integration. Not selected for this first package. |
| [RealEye Light Open](https://github.com/RealEye-io/webcam-eyetracker-light-open) | Local browser calibration and gaze estimation | Alternative turnkey calibration baseline; 17-point workflow and AGPL/commercial licensing. Repository accuracy claims are not SAGE results. |
| [SeeSo/Eyedid](https://docs.eyedid.ai/docs/Legacy%20SeeSo/api/web-api-docs/) | Commercial browser eye-tracking SDK | Separate license-key/provider dependency. Not a configuration supplied by the existing DeepSeek API key. |

A bounded search of the official Harness repository, public DSH plugin catalogs, and GitHub queries (`deepseek harness gaze`, `topic:dsh-plugin eye tracking`, `dsh eyetracking`, `dsh gaze in:readme`) found no verifiable drop-in gaze-to-AOI DSH plugin. This is a search result, not proof that none exists. The Hugging Face app's model/dataset search calls returned unavailable-tool errors, so official repository links and public Hub pages were used instead. No image was sent to a hosted demo.

The [official UniGaze joint configuration](https://github.com/ut-vision/UniGaze/blob/main/unigaze/configs/exp/joint/X_GC_M_ED_g360.yaml) includes ETH-XGaze, GazeCapture, MPIIGaze, EYEDIAP and Gaze360 training inputs. Its joint checkpoint is therefore not a valid baseline for claiming that these same training domains were unseen. Published paper: [UniGaze, WACV 2026](https://openaccess.thecvf.com/content/WACV2026/papers/Qin_UniGaze_Towards_Universal_Gaze_Estimation_via_Large-scale_Pre-Training_WACV_2026_paper.pdf). Prefer the published year over the repository's stale 2025 BibTeX example. The released model uses MG-NC-RAI-2.0 terms. Its [official Hugging Face demo](https://huggingface.co/spaces/UniGaze/UniGaze) is a discovery/reference endpoint, not the intended destination for private face data.

## Data that can address transfer

| Source | Useful coverage | Labels and limitations | Access / role |
|---|---|---|---|
| [MPIIGaze](https://www.collaborative-ai.org/research/datasets/MPIIGaze/) | 15 people; 213,659 images collected during everyday laptop use over more than three months | Relevant everyday illumination/appearance changes. Original eye-crop and full-face variants must be distinguished; an eye crop cannot test the complete face-detection pipeline. | Noncommercial scientific use. First relevant desktop domain to inspect. |
| [Gaze360](https://gaze360.csail.mit.edu/), [release notes](https://github.com/erkil1452/gaze360/blob/master/dataset/README.md) | 238 people, indoor/outdoor environments, wide head poses and distances | 3D gaze directions, not browser screen targets. Released head/body crops omit the full scene; invalid landmark fields can be `-1`. Release and processed subset counts differ. | Noncommercial research. Natural-condition and pose stress test; not direct webpage AOI ground truth. |
| [ETH-XGaze](https://ait.ethz.ch/xgaze), [access portal](https://xgaze.ait.ethz.ch/) | 110 people, 18 cameras, over one million images with varied illumination and extreme poses | Controlled capture provides pose/camera diversity, not natural background diversity. Requires careful normalization and camera geometry. | Institutional access request; substantial storage (the 224-pixel release is about 130 GB). Defer bulk download. |
| [GazeCapture](https://gazecapture.csail.mit.edu/), [official code/data description](https://github.com/CSAILVision/GazeCapture) | 1,474 people and about 2.45 million mobile frames | Device/screen-related labels and varied real-world capture. Phone/tablet geometry differs from desktop viewing; valid-detection subsets are smaller. | Official account approval is required. Useful for diversity, not a substitute for desktop validation. |

No large dataset or gated mirror has been downloaded. Use original access routes and retain the dataset version, license, preprocessing and subject/session splits. Do not publish raw faces or copy converted restricted datasets into SAGE. Obtaining access is separate from choosing a benchmark.

## Evaluation before any new training

1. **Package compatibility:** verify actual weights load, preprocessing initializes, no-face frames abstain, start/stop works, coordinates have declared units and stale geometry is rejected. This package covers the offline engineering checks, not gaze accuracy.
2. **Recorded-data baseline:** choose datasets compatible with the provider's inputs. For a 3D estimator, report angular error by domain/subject/pose. For a screen estimator, require target coordinates and camera/display metadata. If preprocessing cannot reconstruct required inputs, mark the domain unsupported instead of reporting an arbitrary score.
3. **Session mapping:** with any supported camera input, compare no session mapping against a brief mapping and evaluate only on different targets. Separately measure full-frame validity, failure to detect eyes, calibration time, error distribution and latency. A webcam or later a verified phone-as-camera setup can provide input; a dedicated eye tracker is not a prerequisite.
4. **Cross-condition check:** evaluate different people, sessions, lighting, glasses, camera positions, head poses and backgrounds. Hold out entire people/sessions/domains; adjacent video frames cannot be random train/test partitions. Keep calibration frames out of validation and model fitting. Report uncertainty over independent subjects/sessions, not millions of correlated frames.
5. **Application benefit:** compare manual/pointer assistance against added gaze on the same tasks. Measure coarse-AOI correctness, abstention/coverage, referent corrections, unnecessary interruptions, task time and calibration burden. Retain replies while gaze changes. A gaze-only improvement does not establish better task outcomes.
6. **Conditional training:** only after a reproducible failure is identified, adapt a lightweight head or distill a comparator with suitable licensed public data. Re-evaluate on held-out domains and account for compute. Personal data collection is last, targeted at a remaining gap, not a prerequisite for starting.

Do not report the public paper's error numbers as measurements of the SAGE implementation. Do not compare pixel errors from different screen sizes without normalization, or angular errors against pixels. UniGaze's older published dependency stack belongs in an isolated environment; do not downgrade an existing project/PyTorch installation.

## Next priorities

- **P0 — local preparation:** complete a reproducible lightweight provider lab and reject invalid inputs. Completed preparation does not mean desktop integration is complete.
- **P0 — dataset protocol:** lock provenance and a compatible evaluation subset before training or downloading hundreds of gigabytes. Record which domains each pretrained model saw.
- **P1 — desktop integration:** run the lab on the desktop; choose a persistent capture mechanism and calibrate against the actual content viewport. Add an explicit quality-aware SAGE gaze adapter with manual fallback. Keep the LLM and Chrome executor unchanged in this phase.
- **P1 — cross-condition measurements:** test broad AOIs and failure cases with camera access. Decide whether the added signal is helpful enough for the application.
- **P2 — targeted adaptation:** use public diverse data only if the baseline fails the chosen criteria. Personal collection and larger-model training remain conditional.
