# Retaining Chrome authorization across SAGE restarts — 0.23.0

The user repeatedly had to click Chrome Allow during application updates and reconnection. Earlier repairs recovered the task tab, but the browser provider still belonged to the SAGE/Harness process. Restarting that process destroyed the authorized connection. The developer's separate diagnostic connection also added avoidable authorization requests. Those earlier repairs did not satisfy the connection-lifetime requirement.

## Implementation

An independent user service retains one official MCP provider and its Chrome connection. SAGE launches a small stdio shim that attaches through an owner-only Unix socket. Closing or restarting SAGE ends that client lease; it does not stop the broker or Chrome. The service belongs to a different systemd cgroup and has no PartOf/BindsTo relationship with Harness. No network listener is introduced by the production broker.

The carrier's existing tool allowlist, fixed scripts and action policy remain in force. An explicit broker configuration cannot silently fall back to direct Chrome attachment. Service failure, a busy lease and an uncertain operation have distinct errors instead of repeatedly asking for Chrome Allow.

Only one client lease dispatches at a time. Queued requests cancelled before dispatch do not execute. An already-dispatched request drains to its actual response, because aborting a caller cannot prove a browser operation stopped. A failed/unknown non-read-only result, including isError:true, blocks further writes across client changes until reviewed. Requests are never replayed after reconnect.

The private directory/socket use modes 0700/0600 and check ownership and symlinks. Stale socket recovery checks for a dead listener and rechecks identity; an active listener is not replaced.

## Verification

Version 0.23.0 was built at 35baafd.

- Host: host-runtime-3a6cb93af2aa.mjs
- Host SHA256: 3a6cb93af2aa9faa5f1029711ba079095d79bc7d55cb34ff89ec9c9710a5add0
- Package SHA256: 5317bbbfe89ba24de57b897a2166671ee19f4a1e993514e436f3405e66280b0d
- Full companion suite: 260 tests passed, zero failures/skips.
- Eleven broker tests, independently rerun by a reviewer, cover leases, EOF, queued cancellation, dispatched-operation drain, partial-write errors, unknown results, server exit and stale sockets.
- A disposable real Chrome and the official provider completed three sequential SDK client sessions while the test proxy counted exactly one upstream browser WebSocket and zero upstream disconnects before cleanup. A dispatched synthetic action completed once after its caller left; the new client read count 1. No model calls or production browser access occurred in this test. See [measured results](chrome-broker-isolated-20261110.json).

Run scripts/check-chrome-broker-browser.mjs with explicit SAGE_MCP_SDK_ROOT, SAGE_CHROME_CONFIG (only the provider CLI is reused) and SAGE_BROKER_CHECK_DIR. The checker creates its own Chrome profile, local synthetic page and test-only counting proxy, then closes its owned processes. The production broker itself uses only Unix IPC.

## Desktop migration and scope

The independent service is installed and running. The existing SAGE connection has been preserved while the new broker requests its initial Chrome authorization. Production migration and the repeated-Harness-restart acceptance check are pending that native user action.

An existing WebSocket cannot be safely transferred from the old provider process. Initial migration therefore requires one authorization for the new persistent connection. Chrome's consent mechanism is not disabled or automated. Browser restarts, revoked/expired authorization, user logout and broker termination may require a new authorization; application-only restart and ordinary client reconnect are the intended no-new-connection cases.

See [installation and recovery](../linux/CHROME_BROKER.md). The preceding form fixes and their live PBMS checks remain documented in [EMBEDDED_FORMS.md](EMBEDDED_FORMS.md). No production financial fields are changed or submitted during connection verification.
