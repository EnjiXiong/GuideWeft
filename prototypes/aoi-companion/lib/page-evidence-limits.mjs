// A compact ordinary page and a self-contained active dialog use distinct
// budgets. Keep reader and evidence validation aligned so a valid late target
// cannot be silently discarded between observation and model guidance.
export const PAGE_EVIDENCE_LIMIT = 24;
export const DIALOG_EVIDENCE_LIMIT = 64;
