"""Score an independently transcribed PBMS endpoint, never assistant messages.

No model or production imports. Human verification and source evidence are still
required; metadata assertions do not establish the authenticity of observations.
"""
import argparse
from decimal import Decimal, InvalidOperation
import hashlib
import json
import math
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
KEY = json.loads((ROOT / "assessor/key.json").read_text())
CRITERIA = [f"C{i:02d}" for i in range(1, 13)]


def money(value):
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        return None
    try:
        number = Decimal(str(value).replace(",", "").strip())
        return number if number.is_finite() and number >= 0 else None
    except InvalidOperation:
        return None


def all_known(values, predicate):
    return None if any(v is None for v in values) else bool(predicate())


def channel(value):
    return {"overseasBill Information": "OverseaBill Information",
            "境外票据": "OverseaBill Information", "国内发票": "Domestic Invoice",
            "通用附件": "General attachment"}.get(value, value)


def score(record, key=KEY):
    result = dict(task_id=record.get("task_id"), task_version=record.get("task_version"),
                  record_kind=record.get("record_kind"), assessment_status="needs_review",
                  checks={c: None for c in CRITERIA}, correct_completion=None,
                  completion_cost_seconds=None, actual_elapsed_seconds=record.get("elapsed_seconds"),
                  study_window_seconds=record.get("study_window_seconds"), study_cost_status="not_configured",
                  failed_criteria_count=None, passed_criteria_count=None, issues=[])
    def pending(reason):
        result["issues"].append(reason)
        return result
    if record.get("end_reason") in ("not_started", "withdrawn"):
        result["assessment_status"] = "not_scored"
        return pending(record["end_reason"])
    if record.get("task_version") != key["version"] or record.get("task_id") not in ("X", "Y"):
        return pending("Unknown task or version; do not silently use a different answer key")
    if record.get("record_kind") not in ("software_test", "pilot", "participant"):
        return pending("Specify evidence kind; software tests are not participant observations")
    if record["record_kind"] == "participant" and key.get("reviewStatus") != "INDEPENDENTLY_REVIEWED_FROZEN":
        return pending("Formal scoring is gated on independent human review and freezing the key")
    if record.get("end_reason") not in ("done", "moderator_stop", "timeout", "gave_up", "system_failure", "session_cap"):
        return pending("Unknown end reason")
    elapsed = record.get("elapsed_seconds")
    if isinstance(elapsed, bool) or not isinstance(elapsed, (int, float)) or not math.isfinite(elapsed) or elapsed < 0:
        return pending("Missing/invalid elapsed time")
    capture = record.get("capture") or {}
    assessor = record.get("assessor") or {}
    if (capture.get("source") != "observer_verified_terminal" or
        capture.get("complete_snapshot") is not True or capture.get("frozen_at_end") is not True):
        return pending("Require an independently verified complete snapshot frozen at task end")
    refs = capture.get("references")
    if (not isinstance(refs, list) or not refs or
        not all(isinstance(r, dict) and r.get("file") and
                isinstance(r.get("sha256"), str) and re.fullmatch(r"[a-f0-9]{64}", r["sha256"]) for r in refs)):
        return pending("Missing evidence references and SHA-256")
    if not isinstance(assessor.get("id"), str) or not assessor["id"].strip():
        return pending("Missing assessor")
    for field in ("description_matches_task", "material_contents_verified"):
        if assessor.get(field) is not None and not isinstance(assessor[field], bool):
            return pending("Human judgements must be true, false or null")
    state = record.get("state")
    if not isinstance(state, dict):
        return pending("Missing terminal state")
    service = state.get("service")
    if not isinstance(service, dict):
        return pending("Missing service confirmation state")
    rows, uploads = state.get("matters"), state.get("uploads")
    if rows is not None and (not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows)):
        return pending("Invalid matter rows")
    if uploads is not None and (not isinstance(uploads, list) or not all(isinstance(u, dict) for u in uploads)):
        return pending("Invalid upload records")
    text_fields = [state.get("br_type"), state.get("description"), service.get("description"), service.get("kind")]
    text_fields += [r.get(f) for r in rows or [] for f in ("pic", "date", "category", "source", "budget")]
    text_fields += [u.get(f) for u in uploads or [] for f in ("document_id", "channel", "status")]
    if any(v is not None and not isinstance(v, str) for v in text_fields):
        return pending("Terminal text fields must be strings or null")
    # Booleans must be genuine observed booleans, never truthy strings.
    booleans = [state.get("review_reached"), state.get("final_br_submitted")]
    booleans += [service.get(k) for k in ("saved", "signed", "completed", "generated_attachment_linked")]
    if any(v is not None and not isinstance(v, bool) for v in booleans):
        return pending("Terminal boolean fields must be true, false or null")
    gold, checks = key[record["task_id"]], result["checks"]
    checks["C01"] = all_known([state.get("br_type")], lambda: state["br_type"].strip() == "Reimburse/Offset BR")
    checks["C02"] = all_known([state.get("description"), service.get("description"), assessor.get("description_matches_task")],
        lambda: bool(state["description"].strip()) and bool(service["description"].strip()) and assessor["description_matches_task"])
    service_values = [service.get(k) for k in ("kind", "amount", "saved", "signed", "completed", "generated_attachment_linked")]
    checks["C03"] = all_known(service_values, lambda: service["kind"] == "service_completion" and
        money(service["amount"]) == money(gold["amount"]) and
        all(service[k] is True for k in ("saved", "signed", "completed", "generated_attachment_linked")))
    def each_row(field, expected):
        if rows is None:
            return None
        return all_known([r.get(field) for r in rows], lambda: bool(rows) and all(r[field] == expected for r in rows))
    checks["C04"] = each_row("pic", "学院经费负责人")
    checks["C05"] = each_row("date", gold["payment_date"])
    checks["C06"] = each_row("category", "Procurement/Computer Software and System")
    if rows is not None:
        def amounts_match():
            if len(rows) != 2:
                return False
            observed = [(str(r["source"]).strip() + "|" + str(r["budget"]).strip(), money(r["amount"])) for r in rows]
            return (len({x[0] for x in observed}) == 2 and
                    dict(observed) == {k: money(v) for k, v in gold["allocations"].items()})
        checks["C07"] = all_known([r.get(f) for r in rows for f in ("source", "budget", "amount")], amounts_match)
    def uploaded(document, destination):
        if uploads is None or assessor.get("material_contents_verified") is None:
            return None
        fields = [u.get(f) for u in uploads for f in ("document_id", "channel", "status")]
        return all_known(fields, lambda: assessor["material_contents_verified"] is True and any(
            u["document_id"] == document and channel(u["channel"]) == destination and u["status"] == "uploaded" for u in uploads))
    checks["C08"] = uploaded(gold["receipt"], gold["receipt_channel"])
    checks["C09"] = uploaded(gold["main_approval"], "General attachment")
    checks["C10"] = uploaded(gold["co_approval"], "General attachment")
    checks["C11"] = state.get("review_reached")
    checks["C12"] = None if state.get("final_br_submitted") is None else not state["final_br_submitted"]
    result["passed_criteria_count"] = sum(x is True for x in checks.values())
    result["failed_criteria_count"] = sum(x is False for x in checks.values())
    if any(x is None for x in checks.values()):
        return pending("One or more criteria need evidence/human review; do not impute a score")
    # Task correctness has no deadline or turn/retry budget. A study window is
    # optional analyst metadata, never an execution timeout or agent instruction.
    correct = all(checks.values()) and record["end_reason"] in ("done", "moderator_stop", "timeout", "session_cap")
    result.update(assessment_status="scored", correct_completion=correct)
    window = record.get("study_window_seconds")
    if window is not None:
        if isinstance(window, bool) or not isinstance(window, (int, float)) or not math.isfinite(window) or window <= 0:
            result["study_window_seconds"] = None
            result["study_cost_status"] = "invalid_window"
            result["issues"].append("Invalid moderator study window; task correctness is unchanged")
        elif elapsed > window:
            result["study_cost_status"] = "outside_window_needs_review"
            result["issues"].append("Capture is after the recorded study window; do not infer an earlier endpoint or overwrite task correctness")
        else:
            result["study_cost_status"] = "computed"
            result["completion_cost_seconds"] = elapsed if correct else window
    if record["record_kind"] == "software_test":
        result["issues"].append("Software check only; not empirical system performance or user data")
    elif record["record_kind"] == "pilot" and key.get("reviewStatus") != "INDEPENDENTLY_REVIEWED_FROZEN":
        result["issues"].append("Pilot with a provisional key; not a formal participant result")
    return result


def verify_files(record, directory):
    """CLI checks referenced bytes. Humans must still verify what they depict."""
    issues = []
    refs = (record.get("capture") or {}).get("references", [])
    if not isinstance(refs, list):
        return ["Invalid evidence references"]
    for ref in refs:
        if not isinstance(ref, dict) or not isinstance(ref.get("file"), str):
            issues.append("Invalid evidence reference")
            continue
        path = (directory / ref["file"]).resolve()
        if not path.is_relative_to(directory.resolve()) or not path.is_file():
            issues.append("Evidence file missing or outside the evidence directory")
        elif hashlib.sha256(path.read_bytes()).hexdigest() != ref.get("sha256"):
            issues.append("Evidence SHA-256 mismatch")
    return issues


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence", type=Path)
    args = parser.parse_args()
    record = json.loads(args.evidence.read_text())
    result = score(record)
    problems = verify_files(record, args.evidence.parent)
    if problems and result["assessment_status"] != "not_scored":
        result.update(assessment_status="needs_review", correct_completion=None, completion_cost_seconds=None, study_cost_status="needs_review")
        result["issues"].extend(problems)
    print(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
