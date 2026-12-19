from app.services.conversation import _is_confirmation


def test_confirmation_detects_yes_replies():
    for text in [
        "需要",
        "需要，帮我生成",
        "好的",
        "好的，谢谢",
        "可以",
        "行",
        "是的",
        "嗯嗯",
        "ok",
        "生成吧",
    ]:
        assert _is_confirmation(text) is True


def test_confirmation_rejects_condition_changes_and_no():
    for text in ["不用了", "算了", "不要", "预算改成300吧", "等等我想想"]:
        assert _is_confirmation(text) is False
