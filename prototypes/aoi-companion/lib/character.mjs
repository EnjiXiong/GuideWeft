import { InputError } from "./attention.mjs";
export function characterControls(controller, desktop) {
  const state = () => ({ running: desktop.isOpen(), paused: controller.state().paused, automatic: controller.state().automatic });
  return async function control(action) {
    if (action === "open") { desktop.open(); controller.pause(false); }
    else if (action === "close") { controller.pause(true); desktop.close(); }
    else if (action !== "status") throw new InputError("未知的角色操作。", "UNKNOWN_ACTION", 404);
    return state();
  };
}
