# Desktop onboarding and target cues, 0.18.0

On a prepared Ubuntu research desktop, double-click **SAGE**. Choose **开始任务 → 导入任务包…**, select a SAGE ZIP or its extracted manifest.json, review the website, guide, material names and speech prompt, then select **开始**. The HUD shows whether a task is loaded and whether the browser is connected. A new process starts with an empty task. Importing and cancelling a preview makes no task or browser request.

On a new Ubuntu 24.04 x86-64 desktop, install the .deb with the graphical package installer and open **SAGE** from Applications. The setup window detects the Chrome debug port, opens Chrome’s opt-in connection settings and offers the official Harness model settings. Sign in to the task website and approve Chrome’s own connection prompt. Select **连接与模型设置** from the app shortcut to reopen setup. Voice recording is user-initiated. First use of local speech recognition may require a model download.

## Portable task files

A ZIP can contain a single enclosing folder. Each indexed file is verified against the manifest before preview. Guides and facts are UTF-8. A task supplies the goal, URL and speakable prompt, a titled guide, optional facts and a material index. The guide, facts and material names enter guidance through the existing guide evidence path. Materials stay local. The original private PBMS task-X package is also supported.

A manifest has this structure, with each digest replaced by the SHA-256 of its file.

```json
{
  "sageTask": {
    "version": 1,
    "goal": "核对练习材料",
    "url": "https://example.org/",
    "speechPrompt": "请带我核对练习材料。",
    "guide": {"title": "练习指南", "path": "guide.txt"},
    "facts": "facts.txt",
    "materials": ["receipt.txt"]
  },
  "sha256": {"guide.txt": "<digest>", "facts.txt": "<digest>", "receipt.txt": "<digest>"}
}
```

## Build and verification

Run `scripts/build-ubuntu-package.sh /path/to/output.deb /path/to/build-cache` from a prepared build host. Supply `SAGE_HARNESS_SOURCE` pointing to the built official checkout at `22ddee3792402c3e70ec5f86a63c3e3e895a2f60`. The builder stages its production graph outside the user's Harness profile, including the native executor and Chrome MCP. The package carries Node 24.22.1, pnpm 11.28.5 and the built plugin with its vision assets. The published RC under the same version number lacks the required native executor.

Verified on the Ubuntu research desktop with Chrome 155.0.8059.39, 6 November 2026.

- Launched the configured SAGE shortcut. Checked the authenticated HUD state and its running native process.
- Ran `scripts/check-ubuntu-install.py <path-to.deb>` on the extracted package payload with a fresh home, private Harness profile and disposable Chrome. Checked GTK startup, model settings handoff, reuse on a second launch and a read-only connection to the fixture. Graphical OS package installation, human account sign-in and Chrome's interactive consent on another physical device remain to be observed.
- Ran `scripts/check-task-pack.py` through GTK's actual file picker, preview, Cancel and Start. Verified ZIP and expanded folder equivalence, complete submitted context, rejection of modified files and traversal paths. The existing private PBMS ZIP yielded exactly its original 2,342-character context, four material references and original speech prompt. Private materials stayed on the research machine.
- Ran the real Chrome task, review and portal-reader checks. The cue survived an idle read exceeding 12 seconds, unrelated input and edits, scroll and layout shifts. It hid outside the viewport, returned on re-entry, and cleared on target activation, explicit dismissal, same-URL node replacement and navigation. A real mouse click reached the target. Keyboard activation worked. The fixtures performed zero submissions.
- All 139 existing Node tests passed. Collaborator follow-up and formal study observations are tracked separately in issue #7.
