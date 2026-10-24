import { InputError } from "./attention.mjs";
export function characterControls(controller, desktop, executor, browser) {
  const state = () => ({ running: desktop.isOpen(), paused: controller.state().paused, automatic: controller.state().automatic, executionBusy: executor?.state().busy || false });
  return async function control(action) {
    if (action === "open") { await desktop.open(); controller.pause(false); }
    else if (action === "close") { executor?.stop(); controller.pause(true); desktop.close(); await executor?.close(); await browser?.close(); }
    else if (action === "stop") { executor?.stop(); }
    else if (action !== "status") throw new InputError("未知的角色操作。", "UNKNOWN_ACTION", 404);
    return state();
  };
}
