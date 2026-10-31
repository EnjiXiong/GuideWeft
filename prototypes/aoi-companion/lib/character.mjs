import { InputError } from "./attention.mjs";
export function characterControls(controller, desktop, executor, browser, vision, openVision=async()=>{}) {
  const state = () => ({ running: desktop.isOpen(), paused: controller.state().paused, automatic: controller.state().automatic, executionBusy: executor?.state().busy || false,vision:vision?.state()||null });
  return async function control(action) {
    if (action === "open") { await desktop.open(); controller.pause(false); }
    else if (action === "close") { executor?.stop();vision?.stop(); controller.pause(true); desktop.close(); await executor?.close(); await browser?.close(); }
    else if (action === "stop") { executor?.stop(); }
    else if (action === 'vision-open') { if(executor?.state().busy)throw new InputError('请先停止网页任务。');await openVision(); }
    else if (action === 'vision-stop') { vision?.stop(); }
    else if (action === 'vision-pointer') { vision?.select('pointer'); }
    else if (action !== "status") throw new InputError("未知的角色操作。", "UNKNOWN_ACTION", 404);
    return state();
  };
}
