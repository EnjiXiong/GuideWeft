# Persistent Chrome connection for SAGE

The broker is an independent user service. It holds one official Chrome DevTools MCP process and the MCP SDK client which initialized it. SAGE starts a short-lived stdio shim; that shim only forwards bytes to an owner-only Unix socket. The broker creates one SDK server for each downstream, so client request IDs and initialize handshakes never replace the upstream session.

## Interface

- `node scripts/chrome-broker.mjs --socket ABSOLUTE_PATH --config ABSOLUTE_JSON_PATH`
- `node scripts/chrome-broker-shim.mjs --socket ABSOLUTE_PATH`
- `lib/chrome-broker.mjs`: `startChromeBroker({socketPath, sdk, upstream:{command,args,cwd,env}, callTimeoutMs, startupTimeoutMs})`, returning `state()` and `close()` for controlled tests/lifecycle management.
- `lib/mcp-sdk.mjs`: `loadMcpSdk({sdkRoot,harnessRoot})`, returning SDK client/server classes, stdio transports, schemas and framing. It reuses an installed 1.x SDK and never downloads dependencies or reads a browser profile. Explicit `SAGE_MCP_SDK_ROOT` / `SAGE_HARNESS_ROOT` are supported; the source checkout default resolves the neighboring Harness pnpm store.

The daemon config retains the existing `cli` plus `userDataDir` or loopback `endpoint` fields consumed by `chromeAttachArgs`. Optional `mcpSdkRoot` selects an installed SDK explicitly. The SAGE client config additionally uses `brokerSocket` to select the shim; the daemon deliberately ignores that client-side field and still launches the ordinary official MCP command. Do not invoke the upstream `chrome-devtools start` CLI: it restarts existing daemons and changes defaults through `--viaCli`.

`linux/sage-chrome-broker.service` is a user-unit template for this desktop layout, not an installed service. It uses `%t/sage-chrome-broker/server.sock`, a 0700 runtime directory and a 0600 socket. No TCP port is created. It has no `PartOf` or `BindsTo` relationship with Harness, and `Restart=no` prevents an error from repeatedly opening a new browser authorization flow. Normal SAGE/Harness shutdown closes only the shim. User-service startup is idempotent; routine deployments must not restart the broker.

## Ownership, failures and cancellation

Only one downstream has the browser lease. A second client can finish the MCP handshake but receives `SAGE_CHROME_BROKER_BUSY` from tools/list or tools/call. It cannot issue upstream operations. A closed downstream retains its lease until every previously dispatched call has returned or reached the broker timeout.

Calls run serially. Cancellation prevents queued calls from being dispatched. Once an upstream call is dispatched, downstream cancellation does not abort the SDK promise, because that would reject before the browser operation necessarily finished. The broker drains the actual result and never retries or replays a call. Successful in-flight evaluate calls can drain across a shim exit, after which a new client can observe normally. Cancelling or closing SAGE is not represented as undoing an already dispatched browser operation.

A failed/expired non-read-only upstream request, or a non-read-only tool result with `isError:true`, latches an unknown-outcome state. Subsequent mutating/unknown tools fail with `SAGE_CHROME_BROKER_UNCERTAIN`; tools explicitly annotated read-only by the official provider remain available. `evaluate_script` is classified non-read-only by that provider, so an actual evaluation failure can also enter this conservative state. Recovery requires deliberate operator review and an explicit broker restart; neither shim nor broker silently reconnects, retries writes, or downgrades to a direct Chrome connection. Ordinary successful evaluation drain does not latch this state.

Connection markers are `SAGE_CHROME_BROKER_UNAVAILABLE`, `SAGE_CHROME_BROKER_BUSY`, `SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE`, and `SAGE_CHROME_BROKER_UNCERTAIN`. Provider stderr is drained without relaying it. Upstream process death is retained as unavailable until explicit service recovery.

A startup lock protects the private socket directory. A same-user stale socket is removed only after its listener refuses connections and its inode is checked again. Existing listeners, insecure directories, symlinks and unrelated files are never replaced. The systemd runtime directory is also removed during an ordinary explicit service stop.

## Migration and limits

The currently live SAGE-owned stdio/MCP session has no supported transfer operation. Moving to this service cannot promise a seamless handoff of that already-open WebSocket. The first migration may require the user's normal Chrome consent once; no code clicks Allow or weakens Chrome security. Browser restart, consent revocation, broker crash or an explicit broker restart can require consent again. The intended guarantee is that ordinary SAGE plugin/Harness restarts preserve a healthy broker and its already-authorized upstream connection.

Only transport state is retained. SAGE must freshly bind its explicitly requested page and retain its existing tool allowlist, target validation, approvals and uncertain-write policies. No task facts, credentials, approved writes or page ownership are restored automatically across an application restart.

`test/chrome-broker.test.mjs` uses a fake SDK MCP child and private temporary Unix sockets. It tests distinct client IDs, single initialization, exclusive leases, EOF, serial draining, cancellation, unknown write outcomes, no automatic respawn and stale-socket recovery. It does not connect to a real browser or a model.
