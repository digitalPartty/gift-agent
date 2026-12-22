from app.services.profile import (
    ProfileData,
    ProfileFieldData,
    extract_profile,
    merge_profile_fields,
    missing_labels,
    next_question,
    reconcile_profile,
    repair_field_quotes,
)


def test_extracts_demo_profile_then_goal_marks_ready():
    profile = ProfileData()
    fields: list[dict[str, str]] = []

    result = extract_profile(
        "女朋友小周下周生日，预算 500 以内。她喜欢摄影，周末常带着微单出门。", profile, fields
    )
    profile = result.profile
    fields = [item.to_dict() for item in merge_profile_fields(fields, result.fields)]
    assert profile.recipient_name == "小周"
    assert profile.relation == "partner"
    assert profile.occasion == "birthday"
    assert profile.budget_max == 500
    assert profile.interests == ["摄影"]
    assert profile.gift_goal is None
    assert missing_labels(profile) == ["送礼目的"]
    assert "想达成什么" in (next_question(profile, 1) or "")

    result = extract_profile("这次主要想维护好关系，表达一下心意。", profile, fields)
    profile = result.profile
    fields = [item.to_dict() for item in merge_profile_fields(fields, result.fields)]
    assert profile.gift_goal == "维护关系"
    assert missing_labels(profile) == []
    assert next_question(profile, 2) is None
    assert [item["id"] for item in fields][:3] == ["relation", "occasion", "photography"]


def test_superior_and_career_goal_are_recognized():
    result = extract_profile(
        "想给领导送个生日礼物，预算 500，主要想职场铺路，希望以后多关照。",
        ProfileData(),
        [],
    )
    assert result.profile.relation == "superior"
    assert result.profile.occasion == "birthday"
    assert result.profile.gift_goal == "职场铺路"
    assert missing_labels(result.profile) == []


def test_coming_of_age_is_recognized_as_its_own_occasion():
    result = extract_profile("女儿琳琳明天成人礼", ProfileData(), [])
    assert result.profile.occasion == "coming_of_age"
    assert result.profile.occasion_text == "成人礼"
    assert result.profile.relation == "child"
    assert result.profile.recipient_name == "琳琳"
    occasion = next(field for field in result.fields if field.id == "occasion")
    assert occasion.value == "成人礼"
    assert occasion.quote == "明天成人礼"


def test_coming_of_age_wins_over_birthday_when_both_are_mentioned():
    result = extract_profile("18岁生日 成人礼", ProfileData(), [])
    assert result.profile.occasion == "coming_of_age"


def test_relation_quote_is_verbatim_when_name_comes_from_an_earlier_turn():
    result = extract_profile("我女儿", ProfileData(recipient_name="琳琳"), [])
    relation = next(field for field in result.fields if field.id == "relation")
    assert relation.quote == "女儿"
    assert relation.quote in "我女儿"


def test_budget_quote_is_a_verbatim_slice_of_the_user_message():
    result = extract_profile("预算 300 到 500", ProfileData(), [])
    budget = next(field for field in result.fields if field.id == "budget")
    assert budget.quote
    assert budget.quote in "预算 300 到 500"


def test_repair_field_quotes_fixes_legacy_budget_and_relation_quotes():
    fields = [
        ProfileFieldData("budget", "预算", "¥50 以内", "预算 ¥50 以内"),
        ProfileFieldData("relation", "关系", "女儿", "女儿琳琳"),
    ]
    fixed = repair_field_quotes(fields, ["预算 50 以内", "我女儿"])
    assert fixed[0].quote == "预算 50 以内"
    assert fixed[1].quote == "女儿"


def test_reconcile_profile_combines_existing_purpose_fields():
    profile = ProfileData(relation="child", occasion="birthday", budget_max=500)
    fields = [
        ProfileFieldData("encourage_learning", "目的", "鼓励她学新东西", "想鼓励她学点新东西"),
        ProfileFieldData("independence", "目的", "希望她学会独立", "希望她学会独立"),
        ProfileFieldData("encourage_learning", "目的", "鼓励她学新东西", "想鼓励她学点新东西"),
    ]
    assert reconcile_profile(profile, fields).gift_goal == "鼓励她学新东西，希望她学会独立"
    assert missing_labels(profile) == []


def test_reconcile_profile_keeps_existing_goal():
    profile = ProfileData(gift_goal="维护关系")
    fields = [ProfileFieldData("goal", "目的", "表达感谢", "感谢")]
    assert reconcile_profile(profile, fields).gift_goal == "维护关系"


def test_reconcile_profile_keeps_unknown_occasion_as_text():
    profile = ProfileData()
    fields = [ProfileFieldData("occasion", "场合", "谢师宴", "明天谢师宴")]
    assert reconcile_profile(profile, fields).occasion_text == "谢师宴"
    assert profile.occasion is None
    assert "什么日子" not in missing_labels(profile)


def test_reconcile_profile_recovers_relation_and_budget_from_fields():
    profile = ProfileData()
    fields = [
        ProfileFieldData("relation", "关系", "女儿", "我女儿"),
        ProfileFieldData("budget", "预算", "¥300–500", "300 到 500"),
    ]
    assert reconcile_profile(profile, fields).relation == "child"
    assert (profile.budget_min, profile.budget_max) == (300, 500)


def test_reconcile_profile_keeps_known_occasion_text_from_code():
    profile = ProfileData(occasion="coming_of_age")
    assert reconcile_profile(profile, []).occasion_text == "成人礼"


def test_budget_follow_up_replaces_upper_bound():
    profile = ProfileData(relation="partner", occasion="birthday", budget_max=500)
    result = extract_profile("再便宜一点，最好 300 以内", profile, [])
    assert result.profile.budget_max == 300
    assert result.profile.budget_min is None


def test_unknown_input_asks_for_missing_core_fields():
    result = extract_profile("你好", ProfileData(), [])
    assert result.changed is False
    assert missing_labels(result.profile) == ["给谁", "什么日子", "预算多少"]


def test_condolence_is_recognized_from_colloquial_words():
    result = extract_profile("上司 三天后 家里人挂了 预算50", ProfileData(), [])
    assert result.profile.relation == "superior"
    assert result.profile.occasion == "condolence"
    assert result.profile.budget_max == 50
    assert missing_labels(result.profile) == []
    assert next_question(result.profile, 4) is None
    occasion_field = next(field for field in result.fields if field.id == "occasion")
    assert occasion_field.value == "白事"
    assert occasion_field.quote == "人挂了"

    result = extract_profile("就是白事 这个你懂吗？就是死人了 白事", result.profile, [])
    assert result.profile.occasion == "condolence"


def test_negative_interest_phrases_are_not_extracted_as_interests():
    result = extract_profile(
        "她喜欢摄影，但不怎么喜欢咖啡，也不想买相机，不爱运动。",
        ProfileData(),
        [],
    )
    assert result.profile.interests == ["摄影"]
    assert result.profile.wishes == []


def test_negated_wish_is_not_extracted_and_bare_que_is_not_a_wish():
    result = extract_profile("她不想买相机，也不缺安全感。", ProfileData(), [])
    assert result.profile.wishes == []
    assert result.profile.interests == []

    result = extract_profile("她缺一个相机，也缺一台咖啡机。", ProfileData(), [])
    assert result.profile.wishes == ["相机", "咖啡机"]


def test_existing_and_wish_use_shared_canonical_rules():
    result = extract_profile(
        "她家里有一台微单，一直想买三脚架，还喜欢摄影。",
        ProfileData(),
        [],
    )
    assert result.profile.already_has == ["微单相机"]
    assert result.profile.wishes == ["三脚架"]
    assert result.profile.interests == ["摄影"]
    assert {field.id: field.value for field in result.fields} == {
        "camera": "微单相机",
        "tripod": "三脚架",
        "photography": "摄影",
    }
