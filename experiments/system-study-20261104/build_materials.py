"""Build prospective allocations and EMPTY capture templates, never observations.

Python standard library only. No network, model, app, participant or credentials.
The four sequences cross condition order with task assignment. Full blocks are
balanced; incomplete blocks minimize condition/assignment imbalance first.
"""
from collections import Counter
import csv
import itertools
import json
from pathlib import Path
import random

ROOT = Path(__file__).resolve().parent
DESIGN = json.loads((ROOT / "design.json").read_text(encoding="utf-8"))
SEQUENCES = (
    (("M", "X"), ("S", "Y")),
    (("S", "X"), ("M", "Y")),
    (("M", "Y"), ("S", "X")),
    (("S", "Y"), ("M", "X")),
)


def write_csv(path, fields, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def cells(sequence_ids):
    cp, ct, tp = Counter(), Counter(), Counter()
    for seq in sequence_ids:
        for period, (condition, task) in enumerate(SEQUENCES[seq], 1):
            cp[f"{condition}/{period}"] += 1
            ct[f"{condition}/{task}"] += 1
            tp[f"{task}/{period}"] += 1
    for counter, keys in (
        (cp, (f"{c}/{p}" for c in "MS" for p in (1, 2))),
        (ct, (f"{c}/{t}" for c in "MS" for t in "XY")),
        (tp, (f"{t}/{p}" for t in "XY" for p in (1, 2))),
    ):
        for key in keys:
            counter[key] += 0
    return cp, ct, tp


def imbalance(counter):
    return max(counter.values()) - min(counter.values())


def allocate(n):
    if not 6 <= n <= DESIGN["recruitmentCap"]:
        raise ValueError("Allocation supports 6–12; smaller samples need a formative protocol")
    rng = random.Random(DESIGN["seed"] + n)
    sequence_ids = []
    for _ in range(n // 4):
        block = list(range(4))
        rng.shuffle(block)
        sequence_ids.extend(block)
    if n % 4:
        choices = list(itertools.combinations(range(4), n % 4))
        scores = {extra: tuple(imbalance(c) for c in cells(sequence_ids + list(extra))) for extra in choices}
        minimum = min(scores.values())
        extra = list(rng.choice([c for c in choices if scores[c] == minimum]))
        rng.shuffle(extra)
        sequence_ids.extend(extra)
    rows = []
    for index, seq in enumerate(sequence_ids, 1):
        for period, (condition, task) in enumerate(SEQUENCES[seq], 1):
            rows.append(dict(allocation_slot=f"P{index:02d}", block=(index - 1) // 4 + 1,
                             sequence=seq + 1, period=period, condition=condition,
                             task_instance=task,
                             status="PLANNED_NOT_ENROLLED_NOT_OBSERVED"))
    assert len(rows) == n * 2
    for index in range(n):
        pair = rows[2 * index:2 * index + 2]
        assert {r["condition"] for r in pair} == {"M", "S"}
        assert {r["task_instance"] for r in pair} == {"X", "Y"}
        assert [r["period"] for r in pair] == [1, 2]
    cp, ct, tp = cells(sequence_ids)
    assert imbalance(cp) <= 1 and imbalance(ct) <= 1
    assert imbalance(tp) <= 2
    if n % 4 == 0:
        assert imbalance(cp) == imbalance(ct) == imbalance(tp) == 0
    checks = dict(planned_participants=n, planned_task_attempts=len(rows), observed_participants=0,
                  condition_by_period=dict(sorted(cp.items())), condition_by_task=dict(sorted(ct.items())),
                  task_by_period=dict(sorted(tp.items())), all_margins_exactly_balanced=n % 4 == 0,
                  limitation="N=6/10 cannot simultaneously balance all three margins; odd N has near-balance. Attrition can disturb any planned balance.")
    return rows, checks


def main():
    assert set(DESIGN["conditions"]) == {"M", "S"}
    assert DESIGN["tasksPerParticipant"] == 2 and DESIGN["surveyItemsPerCondition"] == 3
    assert sum(DESIGN["sessionBudgetMinutes"].values()) == DESIGN["sessionMaximumMinutes"] == 25
    assert sum(DESIGN["moderatorStagePlanningSeconds"]) == 60 * DESIGN["sessionMaximumMinutes"]
    assert DESIGN["agentExecutionLimits"] == {"timeLimitSeconds": None, "turnLimit": None, "retryLimit": None}
    assert DESIGN["mandatoryExtraParticipantSubstudies"] == []
    checks = {}
    for n in range(6, 13):
        rows, checks[str(n)] = allocate(n)
        write_csv(ROOT / f"allocation_{n}.csv", rows[0].keys(), rows)
    system_rows = [dict(scenario_id=f"SYS{i:02d}", repeat=r, status="PLANNED_NOT_EXECUTED")
                   for i in range(1, 9) for r in (1, 2)]
    assert len(system_rows) == DESIGN["systemCheck"]["plannedAttempts"] == 16
    write_csv(ROOT / "system_schedule.csv", system_rows[0].keys(), system_rows)
    templates = {
        "task_outcomes.csv": ["participant_id", "allocation_slot", "period", "condition", "task_instance", "system_version", "task_version", "started", "elapsed_seconds", "study_window_seconds", "terminal_correct", "completion_cost_seconds", "study_cost_status", "failed_criteria_count", "moderator_help_count", "observed_user_wait_seconds", "terminal_evidence_ref", "assessor_id", "assessment_status", "end_reason", "notes"],
        "condition_feedback.csv": ["participant_id", "period", "condition", "satisfaction_1_7", "meets_needs_1_7", "easy_to_use_1_7", "missing_reason"],
        "session_debrief.csv": ["participant_id", "preference_M_S_or_none", "preference_reason", "helpful_event", "burdensome_event", "session_elapsed_minutes", "withdrawal_or_missing_note"],
        "system_attempts.csv": ["scenario_id", "repeat", "system_version", "task_version", "cold_or_warm", "terminal_result", "elapsed_seconds", "end_reason", "operator_assistance_count", "error_or_recovery", "terminal_evidence_ref", "assessor_id", "notes"],
        "process_events.csv": ["participant_id", "attempt_id", "seconds_from_task_start", "event_type", "observed_action_or_issue", "help_initiator", "moderator_words_or_action", "wait_start_seconds", "wait_end_seconds", "evidence_ref"],
        "session_timing.csv": ["participant_id", "session_start", "intro_end_seconds", "task1_start_seconds", "task1_end_seconds", "rating1_end_seconds", "task2_start_seconds", "task2_end_seconds", "rating2_end_seconds", "debrief_end_seconds", "session_end_seconds", "protocol_deviation", "missing_or_withdrawal_note"],
    }
    for name, fields in templates.items():
        # Never overwrite a template into which someone has entered observations.
        path = ROOT / "templates" / name
        if path.exists():
            with path.open(encoding="utf-8", newline="") as f:
                if len(list(csv.reader(f))) > 1:
                    raise RuntimeError(f"Refusing to overwrite populated capture file: {path}")
        write_csv(path, fields, [])
    result = dict(status="PLANNING_CHECKS_ONLY_NO_RESEARCH_RESULTS", seed=DESIGN["seed"],
                  participant_unit=True, session_maximum_minutes=25, outcomes_collected=0,
                  allocations=checks, system_attempts_planned_not_executed=16)
    (ROOT / "allocation_checks.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(dict(planned_sample_sizes=list(checks), budget_minutes=25,
                          max_planned_user_attempts=24, system_attempts_planned=16, observed_participants=0)))


if __name__ == "__main__":
    main()
