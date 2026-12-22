"""Deterministic recommendation-accuracy gate over labelled scenarios.

Usage (from backend/): `uv run python evals/run_eval.py`
Exits non-zero when any metric falls below the thresholds in scenarios.json.
"""

import asyncio
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.integrations.web_search import SearchResult  # noqa: E402
from app.services.profile import ProfileData, ProfileFieldData  # noqa: E402
from app.services.source_check import check_source  # noqa: E402
from app.services.web_coach import check_recommendation, profile_conflict  # noqa: E402


def _rate(numerator: int, denominator: int) -> float:
    return numerator / denominator if denominator else 0.0


async def run() -> int:
    data = json.loads((Path(__file__).parent / "scenarios.json").read_text(encoding="utf-8"))
    thresholds: dict[str, float] = data["thresholds"]
    failures: list[str] = []
    observations: list[str] = []
    counts = {
        "delivered": 0,
        "priced": 0,
        "budget_ok": 0,
        "taboo_ok": 0,
        "source_ok": 0,
        "priced_source": 0,
        "price_hit": 0,
        "rejected_expected": 0,
        "rejected_ok": 0,
        "expected_accept": 0,
        "false_rejects": 0,
    }

    for scenario in data["scenarios"]:
        scenario_id = scenario["id"]
        profile = ProfileData.from_dict(scenario["profile"])
        fields = [ProfileFieldData(**item) for item in scenario["fields"]]
        fields_by_id = {field.id: field for field in fields}
        results = [
            SearchResult(title=item["title"], url=item["url"], snippet=item.get("snippet", ""))
            for item in scenario["search_results"]
        ]
        results_by_url = {result.url: result for result in results}
        pages = {item["url"]: item.get("page_text", "") for item in scenario["search_results"]}
        user_texts = list(scenario["user_messages"])

        async def fetcher(url: str, pages: dict[str, str] = pages) -> str | None:
            return pages.get(url)

        for candidate in scenario["candidates"]:
            expect = candidate["expect"]
            label = candidate.get("label", candidate["recommendation"]["name"])
            draft, error = check_recommendation(
                candidate["recommendation"],
                results_by_url=results_by_url,
                fields_by_id=fields_by_id,
                profile=profile,
                user_texts=user_texts,
            )
            accepted = draft is not None
            if expect == "accept":
                counts["expected_accept"] += 1
                if not accepted:
                    counts["false_rejects"] += 1
                    failures.append(f"{scenario_id} / {label}: 应通过却被拒：{error}")
                    continue
            else:
                counts["rejected_expected"] += 1
                if accepted:
                    failures.append(f"{scenario_id} / {label}: 应被拒却通过了校验")
                else:
                    counts["rejected_ok"] += 1
                continue

            assert draft is not None
            counts["delivered"] += 1
            if draft.price > 0:
                counts["priced"] += 1
                below = profile.budget_min is not None and draft.price < profile.budget_min
                above = profile.budget_max is not None and draft.price > profile.budget_max
                if not below and not above:
                    counts["budget_ok"] += 1
                else:
                    failures.append(f"{scenario_id} / {label}: 已交付推荐超出预算")
            conflict = profile_conflict(draft.name, draft.category, draft.tags, profile)
            if conflict is None:
                counts["taboo_ok"] += 1
            else:
                failures.append(f"{scenario_id} / {label}: 已交付推荐存在冲突：{conflict}")

            check = await check_source(
                name=draft.name,
                price=draft.price,
                url=draft.source_url or "",
                fetcher=fetcher,
            )
            if check.source_verified:
                counts["source_ok"] += 1
            else:
                observations.append(f"{scenario_id} / {label}: 来源未支持该推荐（{check.note}）")
            if draft.price > 0:
                counts["priced_source"] += 1
                if check.price_verified:
                    counts["price_hit"] += 1

    metrics = {
        "budget_compliance_rate": _rate(counts["budget_ok"], counts["priced"]),
        "taboo_conflict_rate": 1 - _rate(counts["taboo_ok"], counts["delivered"]),
        "source_support_rate": _rate(counts["source_ok"], counts["delivered"]),
        "price_hit_rate": _rate(counts["price_hit"], counts["priced_source"]),
        "gold_rejection_recall": _rate(counts["rejected_ok"], counts["rejected_expected"]),
        "false_reject_rate": _rate(counts["false_rejects"], counts["expected_accept"]),
    }
    unknown_price_rate = 1 - _rate(counts["priced"], counts["delivered"])

    print("Gift Agent 推荐质量门槛")
    print(
        f"delivered={counts['delivered']} priced={counts['priced']} "
        f"expected_reject={counts['rejected_expected']} "
        f"unknown_price_rate={unknown_price_rate:.3f}"
    )
    failed = False
    for name, value in metrics.items():
        limit = thresholds[name]
        upper_bound = name in {"taboo_conflict_rate", "false_reject_rate"}
        ok = value <= limit if upper_bound else value >= limit
        failed = failed or not ok
        comparator = "<=" if upper_bound else ">="
        print(f"{'PASS' if ok else 'FAIL'}  {name:24} {value:.3f}  {comparator} {limit:.3f}")
    if failures:
        print("\n失败明细：")
        for failure in failures:
            print(f"- {failure}")
    if observations:
        print("\n观测（已计入来源支持率）：")
        for observation in observations:
            print(f"- {observation}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
