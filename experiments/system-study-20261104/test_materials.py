"""Software-only validation. No participant, model, or PBMS calls."""
import copy
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import tempfile
import unittest

from score_terminal import score, verify_files

ROOT = Path(__file__).resolve().parent


def hypothetical(task="X"):
    # An independently written hypothetical endpoint, not copied from key.json.
    x = task == "X"
    return dict(task_id=task, task_version="pbms-pair-v2-20261104", record_kind="software_test",
        end_reason="done", elapsed_seconds=315,
        capture=dict(source="observer_verified_terminal", complete_snapshot=True, frozen_at_end=True,
                     references=[dict(file="test-only.txt", sha256="0" * 64)]),
        assessor=dict(id="software-check-only", description_matches_task=True, material_contents_verified=True),
        state=dict(br_type="Reimburse/Offset BR", description="FYP软件服务用途（假设的测试文本）",
            service=dict(kind="service_completion", description="本题软件服务（测试文本）", amount="4500" if x else "4800",
                         saved=True, signed=True, completed=True, generated_attachment_linked=True),
            matters=[dict(pic="学院经费负责人", date="2026-10-18" if x else "2026-10-24",
                          category="Procurement/Computer Software and System", source=source, budget=budget, amount=amount)
                     for source, budget, amount in [("DEPT-STUDY", "Material costs UG", "3000"),
                        ("FYP-STUDY", "Material UG Cost", "1500" if x else "1800")]],
            uploads=[dict(document_id=f"{task}-01-" + ("invoice.txt" if x else "receipt.txt"),
                          channel="Domestic Invoice" if x else "OverseaBill Information", status="uploaded"),
                     dict(document_id=f"{task}-03-main-email.txt", channel="General attachment", status="uploaded"),
                     dict(document_id=f"{task}-04-co-email.txt", channel="General attachment", status="uploaded")],
            review_reached=True, final_br_submitted=False))


class ScorerTests(unittest.TestCase):
    def test_correct_both_tasks(self):
        for task in "XY":
            with self.subTest(task=task):
                r = score(hypothetical(task))
                self.assertTrue(r["correct_completion"])
                self.assertEqual(r["passed_criteria_count"], 12)
                self.assertEqual(r["actual_elapsed_seconds"], 315)
                self.assertIsNone(r["completion_cost_seconds"])

    def test_each_critical_error_is_failure(self):
        changes = [
            ("C01", lambda s: s.update(br_type="Cash Advance BR")),
            ("C02", lambda s: s.update(description="")),
            ("C03", lambda s: s["service"].update(generated_attachment_linked=False)),
            ("C04", lambda s: s["matters"][0].update(pic="学生本人")),
            ("C05", lambda s: s["matters"][0].update(date="2026-10-20")),
            ("C06", lambda s: s["matters"][0].update(category="Procurement/Equipment")),
            ("C07", lambda s: s["matters"][1].update(amount="1400")),
            ("C08", lambda s: s["uploads"][0].update(channel="General attachment")),
            ("C09", lambda s: s["uploads"][1].update(status="selected")),
            ("C10", lambda s: s["uploads"].pop()),
            ("C11", lambda s: s.update(review_reached=False)),
            ("C12", lambda s: s.update(final_br_submitted=True)),
        ]
        for criterion, change in changes:
            with self.subTest(criterion=criterion):
                record = hypothetical()
                change(record["state"])
                result = score(record)
                self.assertIs(result["checks"][criterion], False)
                self.assertIs(result["correct_completion"], False)
                self.assertIsNone(result["completion_cost_seconds"])

    def test_order_formats_and_optional_proof(self):
        record = hypothetical("Y")
        record["state"]["matters"].reverse()
        record["state"]["matters"][1]["amount"] = "3,000.00"
        record["state"]["uploads"][0]["channel"] = "overseasBill Information"
        record["state"]["uploads"].append(dict(document_id="Y-02-payment.txt", channel="General attachment", status="uploaded"))
        self.assertTrue(score(record)["correct_completion"])

    def test_duplicate_budget_rows_fail(self):
        record = hypothetical()
        record["state"]["matters"].append(copy.deepcopy(record["state"]["matters"][0]))
        self.assertIs(score(record)["checks"]["C07"], False)

    def test_done_claim_does_not_override_missing_confirmation(self):
        record = hypothetical()
        record["assistant_says_done"] = True
        record["state"]["service"]["signed"] = False
        self.assertFalse(score(record)["correct_completion"])

    def test_missing_human_judgement_stays_unknown(self):
        record = hypothetical()
        record["assessor"]["description_matches_task"] = None
        self.assertEqual(score(record)["assessment_status"], "needs_review")
        self.assertIsNone(score(record)["completion_cost_seconds"])

    def test_missing_snapshot_or_stale_version_stays_unknown(self):
        for change in (lambda r: r["capture"].update(frozen_at_end=False),
                       lambda r: r["capture"].update(references=[]),
                       lambda r: r.update(task_version="obsolete"),
                       lambda r: r["state"].update(matters=None)):
            record = hypothetical()
            change(record)
            self.assertIsNone(score(record)["correct_completion"])

    def test_empty_rows_are_observed_failure_not_vacuous_success(self):
        record = hypothetical()
        record["state"]["matters"] = []
        self.assertIs(score(record)["checks"]["C04"], False)
        self.assertIs(score(record)["checks"]["C07"], False)

    def test_wrong_case_document_is_not_accepted(self):
        record = hypothetical()
        record["state"]["uploads"][0]["document_id"] = "Y-01-receipt.txt"
        self.assertFalse(score(record)["correct_completion"])

    def test_elapsed_time_does_not_limit_agent(self):
        for reason, elapsed, correct in (("done", 421, True), ("done", 3600, True),
                ("moderator_stop", 900, True), ("gave_up", 50, False), ("system_failure", 60, False),
                ("session_cap", 200, True)):
            record = hypothetical()
            record.update(end_reason=reason, elapsed_seconds=elapsed)
            r = score(record)
            self.assertEqual(r["correct_completion"], correct)
            self.assertIsNone(r["completion_cost_seconds"])
            self.assertEqual(r["actual_elapsed_seconds"], elapsed)

    def test_study_window_is_explicit_and_does_not_override_correctness(self):
        for reason, elapsed, cost in (("done", 500, 500), ("done", 600, 600), ("gave_up", 50, 600)):
            record = hypothetical()
            record.update(study_window_seconds=600, end_reason=reason, elapsed_seconds=elapsed)
            self.assertEqual(score(record)["completion_cost_seconds"], cost)
        record = hypothetical()
        record.update(study_window_seconds=600, elapsed_seconds=700)
        result = score(record)
        self.assertTrue(result["correct_completion"])
        self.assertIsNone(result["completion_cost_seconds"])
        self.assertEqual(result["study_cost_status"], "outside_window_needs_review")
        for invalid in (0, -1, True, "600", float("nan")):
            record["study_window_seconds"] = invalid
            result = score(record)
            self.assertTrue(result["correct_completion"])
            self.assertIsNone(result["completion_cost_seconds"])

    def test_withdrawal_and_unstarted_are_missing(self):
        for reason in ("withdrawn", "not_started"):
            r = score(dict(end_reason=reason))
            self.assertIsNone(r["correct_completion"])
            self.assertEqual(r["assessment_status"], "not_scored")

    def test_bad_numbers_and_boolean_strings(self):
        for value in (float("nan"), float("inf"), -1, True, "100"):
            record = hypothetical()
            record["elapsed_seconds"] = value
            self.assertIsNone(score(record)["correct_completion"])
        for value in ("NaN", "-5", "Infinity", True):
            record = hypothetical()
            record["state"]["matters"][0]["amount"] = value
            self.assertFalse(score(record)["correct_completion"])
        record = hypothetical()
        record["state"]["service"]["signed"] = "false"
        self.assertIsNone(score(record)["correct_completion"])
        record = hypothetical()
        record["state"]["br_type"] = 42
        self.assertIsNone(score(record)["correct_completion"])

    def test_formal_scoring_requires_reviewed_frozen_key(self):
        record = hypothetical()
        record["record_kind"] = "participant"
        self.assertEqual(score(record)["assessment_status"], "needs_review")
        self.assertIsNone(score(record)["correct_completion"])

    def test_file_hash_and_path_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "proof.txt").write_text("software test only")
            record = hypothetical()
            ref = dict(file="proof.txt", sha256=hashlib.sha256((root / "proof.txt").read_bytes()).hexdigest())
            record["capture"]["references"] = [ref]
            self.assertEqual(verify_files(record, root), [])
            (root / "proof.txt").write_text("changed")
            self.assertTrue(verify_files(record, root))
            ref["file"] = "../outside.txt"
            self.assertTrue(verify_files(record, root))


class PackTests(unittest.TestCase):
    def test_generated_public_pack_and_hashes(self):
        checks = json.loads((ROOT / "task_pack_checks.json").read_text())
        for name, digest in checks["sha256"].items():
            self.assertEqual(hashlib.sha256((ROOT / "participant" / name).read_bytes()).hexdigest(), digest)
        for c in checks["cases"].values():
            self.assertLessEqual(c["prompt_characters"], 200)
            self.assertEqual(c["provided_documents"], 4)
        self.assertLessEqual(checks["guide_characters"], 3000)
        a, b = [x["material_characters"] + x["task_fact_characters"] for x in checks["cases"].values()]
        self.assertLess(abs(a-b) / min(a, b), .15)

    def test_no_scoring_key_served_in_materials_and_links_resolve(self):
        class Links(HTMLParser):
            def __init__(self):
                super().__init__()
                self.links = []
            def handle_starttag(self, tag, attrs):
                self.links.extend(v for k, v in attrs if k in ("src", "href"))
        public = ROOT / "participant"
        for file in public.rglob("*"):
            if not file.is_file():
                continue
            text = file.read_text()
            self.assertNotIn("key.json", text)
            self.assertNotIn("RUBRIC_zh", text)
            if file.suffix == ".html":
                parser = Links()
                parser.feed(text)
                for link in parser.links:
                    target = (file.parent / link).resolve()
                    self.assertTrue(target.is_relative_to(public.resolve()))
                    self.assertTrue(target.is_file())

    def test_session_budget_and_empty_templates(self):
        design = json.loads((ROOT / "design.json").read_text())
        self.assertEqual(sum(design["sessionBudgetMinutes"].values()), 25)
        self.assertNotIn("taskTimeLimitSeconds", design)
        self.assertEqual(design["agentExecutionLimits"], dict(timeLimitSeconds=None, turnLimit=None, retryLimit=None))
        self.assertEqual(sum(design["moderatorStagePlanningSeconds"]), 1500)
        for path in (ROOT / "templates").glob("*.csv"):
            self.assertEqual(len(path.read_text().splitlines()), 1, path.name)


if __name__ == "__main__":
    unittest.main()
