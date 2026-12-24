import copy
import hashlib
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

RELATION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "partner": (
        "女朋友",
        "男朋友",
        "女友",
        "男友",
        "老婆",
        "老公",
        "妻子",
        "丈夫",
        "爱人",
        "对象",
        "伴侣",
    ),
    "parent": ("妈妈", "母亲", "爸爸", "父亲", "爸妈", "父母", "岳母", "婆婆", "丈母娘", "公公"),
    "friend": ("朋友", "好友", "闺蜜", "兄弟", "死党", "发小", "同学"),
    "colleague": ("同事", "下属", "客户", "合作伙伴"),
    "superior": ("上司", "领导", "老板", "上级", "主管", "顶头上司"),
    "child": ("孩子", "女儿", "儿子", "小朋友", "侄子", "侄女", "外甥"),
    "teacher": ("老师", "导师", "教练"),
    "other": ("其他",),
}

OCCASION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "birthday": ("生日", "过生", "寿辰"),
    "anniversary": ("结婚纪念日", "纪念日", "周年"),
    "festival": (
        "情人节",
        "七夕",
        "圣诞节",
        "圣诞",
        "春节",
        "新年",
        "中秋",
        "端午",
        "母亲节",
        "父亲节",
        "教师节",
        "儿童节",
        "女神节",
        "520",
    ),
    "graduation": ("毕业",),
    "coming_of_age": ("成人礼", "成年礼", "成人仪式", "成人节"),
    "wedding": ("结婚", "婚礼", "订婚"),
    "housewarming": ("乔迁", "搬家", "入伙", "新房"),
    "visit": ("探病", "看望", "拜访", "满月", "百日"),
    "thank_you": ("感谢", "答谢", "谢礼"),
    "maintenance": ("维护关系", "维系关系", "联络感情", "保持联系", "拉近关系", "走动"),
    "condolence": (
        "白事",
        "丧事",
        "丧礼",
        "葬礼",
        "奔丧",
        "吊唁",
        "吊丧",
        "追悼",
        "追思",
        "出殡",
        "守灵",
        "头七",
        "去世",
        "过世",
        "逝世",
        "病逝",
        "辞世",
        "仙逝",
        "离世",
        "人没了",
        "人走了",
        "死人了",
        "人死了",
        "人挂了",
    ),
}

RELATION_LABELS: dict[str, str] = {
    "partner": "伴侣",
    "parent": "父母",
    "friend": "朋友",
    "colleague": "同事",
    "superior": "上司",
    "child": "孩子",
    "teacher": "老师",
    "other": "TA",
}

OCCASION_LABELS: dict[str, str] = {
    "birthday": "生日",
    "anniversary": "纪念日",
    "festival": "节日",
    "graduation": "毕业",
    "coming_of_age": "成人礼",
    "wedding": "婚礼",
    "housewarming": "乔迁",
    "visit": "探望",
    "thank_you": "答谢",
    "maintenance": "关系维护",
    "condolence": "白事",
}

GIFT_GOAL_KEYWORDS: dict[str, tuple[str, ...]] = {
    "职场铺路": ("升职", "晋升", "提拔", "重用", "评优", "前途", "铺路", "上位"),
    "维护关系": (
        "维护关系",
        "维护好关系",
        "维系",
        "保持关系",
        "拉近关系",
        "搞好关系",
        "联络感情",
        "增进感情",
    ),
    "表达感谢": ("感谢", "答谢", "谢谢"),
    "求人办事": ("求人", "拜托", "帮忙", "办事", "请托"),
    "赔礼道歉": ("道歉", "赔礼", "对不起", "得罪"),
    "表达心意": ("心意", "开心"),
}


@dataclass(frozen=True)
class Topic:
    id: str
    label: str
    keywords: tuple[str, ...]


TOPICS: tuple[Topic, ...] = (
    Topic("photography", "摄影", ("摄影", "拍照", "相机", "微单", "单反", "拍立得", "胶片")),
    Topic(
        "citywalk",
        "城市漫步",
        ("城市漫步", "城市里", "散步", "逛街", "citywalk", "随便走走", "走走"),
    ),
    Topic("coffee", "咖啡", ("咖啡", "手冲", "拿铁", "美式")),
    Topic("reading", "阅读", ("阅读", "看书", "读书", "书籍", "小说", "电子书")),
    Topic("fitness", "运动", ("健身", "运动", "瑜伽", "跑步", "骑行", "游泳", "羽毛球")),
    Topic("music", "音乐", ("音乐", "耳机", "黑胶", "吉他", "钢琴", "唱歌")),
    Topic("travel", "旅行", ("旅行", "旅游", "露营", "户外", "徒步")),
    Topic("gaming", "游戏", ("游戏", "电竞", "主机", "switch", "游戏机")),
    Topic("cooking", "烹饪", ("做饭", "烹饪", "下厨", "烘焙")),
    Topic("pets", "宠物", ("宠物", "养猫", "养狗", "猫", "狗")),
    Topic("beauty", "美妆护肤", ("美妆", "护肤", "化妆", "口红")),
    Topic("art", "手作艺术", ("艺术", "画画", "手作", "手工", "插画", "陶艺")),
    Topic("film", "电影", ("电影", "观影", "动漫")),
    Topic("home", "家居", ("家居", "布置", "软装", "绿植")),
    Topic("tech", "数码", ("数码", "科技", "键盘", "桌面", "充电")),
)

LIFESTYLE_LABELS = {
    "城市漫步",
    "咖啡",
    "阅读",
    "运动",
    "音乐",
    "旅行",
    "游戏",
    "烹饪",
    "宠物",
    "手作艺术",
    "电影",
    "家居",
    "数码",
}

_RELATION_KEYWORDS_SORTED = tuple(
    sorted(
        ((code, keyword) for code, keywords in RELATION_KEYWORDS.items() for keyword in keywords),
        key=lambda item: len(item[1]),
        reverse=True,
    )
)
_OCCASION_KEYWORDS_SORTED = tuple(
    sorted(
        ((code, keyword) for code, keywords in OCCASION_KEYWORDS.items() for keyword in keywords),
        key=lambda item: len(item[1]),
        reverse=True,
    )
)


@dataclass
class ProfileData:
    recipient_name: str | None = None
    relation: str | None = None
    occasion: str | None = None
    occasion_text: str | None = None
    budget_min: int | None = None
    budget_max: int | None = None
    interests: list[str] = field(default_factory=list)
    traits: list[str] = field(default_factory=list)
    already_has: list[str] = field(default_factory=list)
    taboos: list[str] = field(default_factory=list)
    wishes: list[str] = field(default_factory=list)
    gift_style: list[str] = field(default_factory=list)
    gift_goal: str | None = None

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ProfileData":
        return cls(
            recipient_name=_optional_str(data.get("recipient_name")),
            relation=_optional_str(data.get("relation")),
            occasion=_optional_str(data.get("occasion")),
            occasion_text=_optional_str(data.get("occasion_text")),
            budget_min=_optional_int(data.get("budget_min")),
            budget_max=_optional_int(data.get("budget_max")),
            interests=_str_list(data.get("interests")),
            traits=_str_list(data.get("traits")),
            already_has=_str_list(data.get("already_has")),
            taboos=_str_list(data.get("taboos")),
            wishes=_str_list(data.get("wishes")),
            gift_style=_str_list(data.get("gift_style")),
            gift_goal=_optional_str(data.get("gift_goal")),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "recipient_name": self.recipient_name,
            "relation": self.relation,
            "occasion": self.occasion,
            "occasion_text": self.occasion_text,
            "budget_min": self.budget_min,
            "budget_max": self.budget_max,
            "interests": self.interests,
            "traits": self.traits,
            "already_has": self.already_has,
            "taboos": self.taboos,
            "wishes": self.wishes,
            "gift_style": self.gift_style,
            "gift_goal": self.gift_goal,
        }


@dataclass(frozen=True)
class ProfileFieldData:
    id: str
    label: str
    value: str
    quote: str

    def to_dict(self) -> dict[str, str]:
        return {"id": self.id, "label": self.label, "value": self.value, "quote": self.quote}


@dataclass
class ExtractionResult:
    profile: ProfileData
    fields: list[ProfileFieldData]
    changed: bool


def _optional_str(value: Any) -> str | None:
    return value if isinstance(value, str) else None


def _optional_int(value: Any) -> int | None:
    return value if isinstance(value, int) else None


def _str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, str)]


def _clauses(text: str) -> list[str]:
    # Commas count too: quotes stay short enough to underline inside a reason.
    parts = re.split(r"[。！？!?；;\n，,]+", text)
    return [part.strip(" ，,") for part in parts if part.strip(" ，,")]


def _slug_id(prefix: str, value: str) -> str:
    digest = hashlib.sha1(value.encode("utf-8")).hexdigest()[:8]
    return f"{prefix}-{digest}"


def _find_relation(clause: str) -> tuple[str, str] | None:
    for code, keyword in _RELATION_KEYWORDS_SORTED:
        if keyword in clause:
            return code, keyword
    return None


def _find_occasion(clause: str) -> tuple[str, str] | None:
    for code, keyword in _OCCASION_KEYWORDS_SORTED:
        if keyword in clause:
            return code, keyword
    return None


def _find_goal(clause: str) -> str | None:
    for goal, keywords in GIFT_GOAL_KEYWORDS.items():
        if any(keyword in clause for keyword in keywords):
            return goal
    return None


def _extract_recipient_name(text: str, relation_keyword: str) -> str | None:
    pattern = re.compile(
        rf"{re.escape(relation_keyword)}"
        r"([\u4e00-\u9fa5A-Za-z]{1,4}?)"
        r"(?=下周|下个月|下月|这周|这个月|明天|后天|的|过|生日|纪念日|喜欢|想要|一直|预算|"
        r"[，。！？\s]|$)"
    )
    match = pattern.search(text)
    if not match:
        return None
    candidate = match.group(1).strip()
    if candidate in {
        "的",
        "过",
        "生日",
        "下周",
        "这个",
        "那个",
        "喜欢",
        "想要",
        "送",
        "买",
        "挑",
        "选",
    }:
        return None
    return candidate


def _relation_quote(clause: str, keyword: str, name: str | None) -> str:
    combined = f"{keyword}{name}" if name else ""
    # The quote must stay a verbatim slice of the user's message; only attach
    # the name when it directly follows the relation keyword in this clause.
    return combined if combined and combined in clause else keyword


def _occasion_quote(clause: str, keyword: str) -> str:
    index = clause.find(keyword)
    if index < 0:
        return keyword
    start = index
    prefixes = ("下个月", "这个月", "下周", "这周", "下月", "明天", "后天", "今年", "明年", "过")
    for prefix in prefixes:
        if clause[:index].endswith(prefix):
            start = index - len(prefix)
            break
    return clause[start : index + len(keyword)]


def _budget_label(budget_min: int | None, budget_max: int | None) -> str:
    if budget_min is not None and budget_max is not None:
        return f"¥{budget_min}–{budget_max}"
    if budget_max is not None:
        return f"¥{budget_max} 以内"
    if budget_min is not None:
        return f"¥{budget_min} 以上"
    return "预算待定"


def _parse_budget(text: str, profile: ProfileData) -> tuple[int | None, int | None, str] | None:
    low = profile.budget_min
    high = profile.budget_max

    range_match = re.search(
        r"(?:预算|价位|价格)?\s*[¥￥]?\s*(\d{2,6})\s*(?:-|~|—|–|到|至)\s*[¥￥]?\s*(\d{2,6})\s*(?:元|块)?",
        text,
    )
    if range_match and re.search(r"预算|价位|价格|元|块|[-~—–到至]", text):
        left, right = int(range_match.group(1)), int(range_match.group(2))
        if left <= right:
            return left, right, range_match.group(0).strip()

    max_match = re.search(
        r"(?:不超过|最多|低于|少于|别超过|预算(?:是|在|大概|约|差不多|为)?|最好|控制在|封顶)?"
        r"\s*[¥￥]?\s*(\d{2,6})\s*(?:元|块)?\s*(以内|以下|封顶|内|左右|上下)",
        text,
    )
    if max_match:
        amount = int(max_match.group(1))
        qualifier = max_match.group(2)
        if qualifier in {"左右", "上下"}:
            return int(amount * 0.8), amount, max_match.group(0).strip()
        return (
            (low if low is not None and low <= amount else None),
            amount,
            max_match.group(0).strip(),
        )

    min_match = re.search(r"(?:至少|不低于|高于|起步)\s*[¥￥]?\s*(\d{2,6})", text)
    if min_match:
        amount = int(min_match.group(1))
        return (
            amount,
            (high if high is not None and high >= amount else None),
            min_match.group(0).strip(),
        )

    above_match = re.search(r"[¥￥]?\s*(\d{2,6})\s*(?:元|块)?\s*以上", text)
    if above_match:
        amount = int(above_match.group(1))
        return (
            amount,
            (high if high is not None and high >= amount else None),
            above_match.group(0).strip(),
        )

    explicit_match = re.search(
        r"(?:不超过|最多|低于|少于|别超过)\s*[¥￥]?\s*(\d{2,6})",
        text,
    )
    if explicit_match:
        amount = int(explicit_match.group(1))
        return (
            (low if low is not None and low <= amount else None),
            amount,
            explicit_match.group(0).strip(),
        )

    generic_match = re.search(
        r"预算\s*(?:是|在|大概|约|差不多|为)?\s*[¥￥]?\s*(\d{2,6})\s*(?:元|块)?",
        text,
    )
    if generic_match:
        amount = int(generic_match.group(1))
        return (
            (low if low is not None and low <= amount else None),
            amount,
            generic_match.group(0).strip(),
        )

    if "便宜" in text and high is not None:
        new_high = max(50, int(high * 0.8))
        return (low if low is not None and low <= new_high else None), new_high, text.strip()
    if ("贵一点" in text or "提高预算" in text) and high is not None:
        return low, int(high * 1.25), text.strip()
    return None


def _normalize_item(raw: str) -> str:
    item = re.sub(r"^(?:一台|一个|一部|一把|一件|一套|一只|一辆|台|个|部|把|件|套|只|辆)", "", raw)
    item = item.strip(" ，,。！？!?；;的啦呢了")
    return item


CanonicalRule = tuple[str, str, str | None]

_EXISTING_CANONICAL_RULES: tuple[CanonicalRule, ...] = (
    ("微单", "微单相机", "camera"),
    ("单反", "单反相机", "camera"),
    ("拍立得", "拍立得相机", "camera"),
    ("相机", "相机", "camera"),
    ("耳机", "耳机", "headphones"),
    ("键盘", "键盘", "keyboard"),
    ("手表", "手表", "watch"),
    ("平板", "平板电脑", "tablet"),
    ("手机", "手机", "phone"),
    ("咖啡机", "咖啡机", "coffee_machine"),
    ("香水", "香水", "perfume"),
    ("书", "书", None),
)

_WISH_CANONICAL_RULES: tuple[CanonicalRule, ...] = (
    ("三脚架", "三脚架", "tripod"),
    ("相机", "相机", "camera_wish"),
    ("耳机", "耳机", "headphones_wish"),
    ("咖啡机", "咖啡机", "coffee_machine_wish"),
    ("键盘", "键盘", "keyboard_wish"),
    ("香水", "香水", "perfume_wish"),
    ("书", "书", "book_wish"),
)


def _canonicalize(
    raw: str, rules: tuple[CanonicalRule, ...], fallback_prefix: str
) -> tuple[str, str]:
    item = _normalize_item(raw)
    for keyword, canonical, field_id in rules:
        if keyword in item:
            return canonical, field_id or _slug_id(fallback_prefix, canonical)
    return item, _slug_id(fallback_prefix, item)


def _canonical_existing(raw: str) -> tuple[str, str]:
    return _canonicalize(raw, _EXISTING_CANONICAL_RULES, "have")


def _canonical_wish(raw: str) -> tuple[str, str]:
    return _canonicalize(raw, _WISH_CANONICAL_RULES, "wish")


def _extract_taboos(clause: str) -> list[ProfileFieldData]:
    fields: list[ProfileFieldData] = []
    sensitive_match = re.search(
        r"对([^，。；！？]{1,12}?)(?:有点|有些|比较|很|特别)?(?:敏感|过敏)", clause
    )
    if sensitive_match:
        raw = sensitive_match.group(1).strip()
        suffix = "过敏" if "过敏" in clause else "敏感"
        if "香" in raw:
            value, field_id = "香味敏感", "scent"
        elif "酒精" in raw:
            value, field_id = "酒精敏感", "alcohol"
        elif "花粉" in raw:
            value, field_id = "花粉过敏", "pollen"
        elif any(word in raw for word in ("猫", "狗", "动物", "毛")):
            value, field_id = "动物毛过敏", "pets"
        else:
            value = f"{raw}{suffix}"
            field_id = _slug_id("taboo", value)
        fields.append(ProfileFieldData(field_id, "禁忌", value, clause))

    avoid_match = re.search(
        r"(?:不喜欢|讨厌|不要|不能接受|受不了|忌|避开|别送)([^，。；！？]{1,16})", clause
    )
    if avoid_match:
        raw = _normalize_item(avoid_match.group(1))
        if raw and not any(field.value == raw for field in fields):
            fields.append(ProfileFieldData(_slug_id("taboo", raw), "禁忌", raw, clause))
    return fields


def _extract_existing(clause: str) -> ProfileFieldData | None:
    match = re.search(
        r"(?:已经有|已有|家里有|手上有|手里有|现在有|有一台|有一个|有一部|有一把|有一件|有一套)"
        r"(?:一台|一个|一部|一把|一件|一套)?([^，。；！？]{1,18})",
        clause,
    )
    if not match:
        return None
    raw = _normalize_item(match.group(1))
    if not raw:
        return None
    value, field_id = _canonical_existing(raw)
    return ProfileFieldData(field_id, "已有", value, clause)


_WISH_PATTERN = re.compile(
    r"(?:一直没买|一直想买|一直想要|想要|想买|想入|心愿是?|种草了?|打算买|准备买|"
    r"缺(?:一(?:个|台|把|件|套|只|部|辆)|个|把))([^，。；！？]{1,18})"
)
_NEGATED_WISH_PREFIX = re.compile(r"(?:不|没|未)(?:太|怎么|是|再|有|过)?$")


def _extract_wish(clause: str) -> ProfileFieldData | None:
    match = _WISH_PATTERN.search(clause)
    if not match:
        return None
    if _NEGATED_WISH_PREFIX.search(clause[: match.start()]):
        return None
    raw = _normalize_item(match.group(1))
    if not raw:
        return None
    value, field_id = _canonical_wish(raw)
    return ProfileFieldData(field_id, "心愿", value, clause)


_INTEREST_BLOCKERS = re.compile(
    r"敏感|过敏|"
    r"不(?:太|怎么|是那么|是)?喜欢|没(?:那么|有|什么)?(?:喜欢|兴趣)|不感兴趣|"
    r"不爱|讨厌|反感|排斥|厌恶|"
    r"不要|不想要|不想买|不想入|不打算买|不准备买|不考虑买|没打算买|没准备买|"
    r"不能接受|受不了|避开|别送|忌|"
    r"已经有|已有|家里有|手上有|手里有|现在有|一直没买|"
    r"想要|想买|想入|心愿是?|种草了?|打算买|准备买|"
    r"缺(?:一(?:个|台|把|件|套|只|部|辆)|个|把)"
)


def _extract_interests(
    clause: str, profile: ProfileData, existing_ids: set[str]
) -> list[ProfileFieldData]:
    if _INTEREST_BLOCKERS.search(clause):
        return []
    found: list[ProfileFieldData] = []
    for topic in TOPICS:
        if topic.label in profile.interests or topic.id in existing_ids:
            continue
        if any(keyword in clause for keyword in topic.keywords):
            found.append(ProfileFieldData(topic.id, "兴趣", topic.label, clause))
    return found


def _dedupe_fields(fields: list[ProfileFieldData]) -> list[ProfileFieldData]:
    by_id = {field.id: field for field in fields}
    return list(by_id.values())


def merge_profile_fields(
    existing: list[dict[str, Any]], incoming: list[ProfileFieldData]
) -> list[ProfileFieldData]:
    order: list[str] = []
    by_id: dict[str, ProfileFieldData] = {}
    for raw in existing:
        field_id = raw.get("id")
        if not isinstance(field_id, str):
            continue
        label = raw.get("label")
        value = raw.get("value")
        quote = raw.get("quote")
        if not all(isinstance(part, str) for part in (label, value, quote)):
            continue
        order.append(field_id)
        by_id[field_id] = ProfileFieldData(field_id, str(label), str(value), str(quote))
    for incoming_field in incoming:
        if incoming_field.id not in by_id:
            order.append(incoming_field.id)
        by_id[incoming_field.id] = incoming_field
    return [by_id[field_id] for field_id in order]


def extract_profile(
    text: str, existing: ProfileData, existing_fields: list[dict[str, Any]]
) -> ExtractionResult:
    profile = copy.deepcopy(existing)
    existing_ids = {raw["id"] for raw in existing_fields if isinstance(raw.get("id"), str)}
    incoming: list[ProfileFieldData] = []
    clauses = _clauses(text)

    for clause in clauses:
        relation = _find_relation(clause)
        if relation:
            code, keyword = relation
            profile.relation = code
            name = _extract_recipient_name(clause, keyword)
            if name:
                profile.recipient_name = name
            incoming.append(
                ProfileFieldData(
                    "relation",
                    "关系",
                    keyword,
                    _relation_quote(clause, keyword, profile.recipient_name),
                )
            )

        occasion = _find_occasion(clause)
        if occasion:
            code, keyword = occasion
            profile.occasion = code
            profile.occasion_text = OCCASION_LABELS.get(code, keyword)
            value = OCCASION_LABELS.get(code, keyword) if code == "condolence" else keyword
            incoming.append(
                ProfileFieldData("occasion", "场合", value, _occasion_quote(clause, keyword))
            )

        goal = _find_goal(clause)
        if goal and profile.gift_goal is None:
            profile.gift_goal = goal
            incoming.append(ProfileFieldData("goal", "目的", goal, clause))

        taboos = _extract_taboos(clause)
        for taboo_field in taboos:
            if taboo_field.value not in profile.taboos:
                profile.taboos.append(taboo_field.value)
            incoming.append(taboo_field)

        existing_gift = _extract_existing(clause)
        if existing_gift:
            if existing_gift.value not in profile.already_has:
                profile.already_has.append(existing_gift.value)
            incoming.append(existing_gift)

        wish = _extract_wish(clause)
        if wish:
            if wish.value not in profile.wishes:
                profile.wishes.append(wish.value)
            incoming.append(wish)

        for interest_field in _extract_interests(clause, profile, existing_ids):
            if interest_field.value not in profile.interests:
                profile.interests.append(interest_field.value)
            existing_ids.add(interest_field.id)
            incoming.append(interest_field)

    parsed_budget = _parse_budget(text, profile)
    if parsed_budget is not None:
        profile.budget_min, profile.budget_max, budget_quote = parsed_budget
        label = _budget_label(profile.budget_min, profile.budget_max)
        incoming.append(ProfileFieldData("budget", "预算", label, budget_quote))

    if profile.relation is None and profile.recipient_name is None:
        profile.recipient_name = None

    deduped = _dedupe_fields(incoming)
    changed = bool(deduped)
    return ExtractionResult(profile=profile, fields=deduped, changed=changed)


def reconcile_profile(profile: ProfileData, fields: list[ProfileFieldData]) -> ProfileData:
    """Fill canonical profile fields from evidence fields saved by older or looser extractions."""
    for item in reversed(fields):
        value = item.value.strip()
        if not value:
            continue
        if not profile.relation and (item.id == "relation" or item.label == "关系"):
            found = _find_relation(value)
            if found:
                profile.relation = found[0]
        if (
            not profile.occasion
            and not profile.occasion_text
            and (item.id == "occasion" or item.label == "场合")
        ):
            found = _find_occasion(value)
            if found:
                profile.occasion = found[0]
                profile.occasion_text = OCCASION_LABELS.get(found[0], value)
            else:
                profile.occasion_text = value
        if (
            profile.budget_min is None
            and profile.budget_max is None
            and (item.id == "budget" or item.label == "预算")
        ):
            parsed = _parse_budget(value, profile)
            if parsed is not None:
                profile.budget_min, profile.budget_max = parsed[0], parsed[1]
        if not profile.recipient_name and (item.id == "name" or item.label == "名字"):
            profile.recipient_name = value
    if profile.occasion and not profile.occasion_text:
        profile.occasion_text = OCCASION_LABELS.get(profile.occasion, profile.occasion)
    if not profile.gift_goal:
        goals = list(
            dict.fromkeys(
                field.value.strip()
                for field in fields
                if (field.id == "goal" or field.label == "目的") and field.value.strip()
            )
        )
        if goals:
            profile.gift_goal = "，".join(goals)
    return profile


def repair_field_quotes(
    fields: list[ProfileFieldData], user_texts: list[str]
) -> list[ProfileFieldData]:
    """Self-heal legacy quotes that are not a verbatim slice of any user message."""
    joined = "\n".join(user_texts)
    repaired: list[ProfileFieldData] = []
    for item in fields:
        if item.quote and item.quote in joined:
            repaired.append(item)
            continue
        quote = (
            item.value if item.value and any(item.value in text for text in user_texts) else None
        )
        if quote is None and (item.id == "budget" or item.label == "预算"):
            for text in user_texts:
                parsed = _parse_budget(text, ProfileData())
                if parsed is not None:
                    quote = parsed[2]
                    break
        repaired.append(ProfileFieldData(item.id, item.label, item.value, quote or item.quote))
    return repaired


def missing_labels(profile: ProfileData) -> list[str]:
    core: list[str] = []
    if not profile.relation:
        core.append("给谁")
    if not profile.occasion and not profile.occasion_text:
        core.append("什么日子")
    if profile.budget_min is None and profile.budget_max is None:
        core.append("预算多少")
    if core:
        return core
    if not profile.gift_goal and profile.occasion != "condolence":
        return ["送礼目的"]
    return []


def next_question(profile: ProfileData, follow_up_count: int) -> str | None:
    missing = missing_labels(profile)
    if not missing:
        return None
    core = [item for item in missing if item in {"给谁", "什么日子", "预算多少"}]
    if core:
        if len(core) == 3:
            return "先说说 TA 是谁、什么日子、预算大概多少？"
        return f"还需要知道：{'、'.join(core)}。"
    if "送礼目的" in missing:
        return "这次送礼主要想达成什么？比如表达感谢、维护关系，或者希望对方以后多关照。"
    return None


def suggestions_for(profile: ProfileData, missing: list[str]) -> list[str]:
    if "送礼目的" in missing:
        return ["想维护好关系，表达一下心意", "希望对方以后多关照"]
    return []


def _interest_field_id(label: str) -> str:
    return next((topic.id for topic in TOPICS if topic.label == label), _slug_id("interest", label))


def profile_fields_from_data(profile: Mapping[str, Any] | None) -> list[dict[str, str]]:
    """Rebuild evidence fields from a saved recipient profile.

    Reused profiles have no verbatim user quotes in the new conversation, so
    quote is left empty; callers may repair it against the new user messages.
    """
    if not isinstance(profile, Mapping):
        return []
    data = ProfileData.from_dict(dict(profile))
    fields: list[ProfileFieldData] = []
    if data.recipient_name:
        fields.append(ProfileFieldData("name", "名字", data.recipient_name, ""))
    if data.relation:
        fields.append(
            ProfileFieldData(
                "relation", "关系", RELATION_LABELS.get(data.relation, data.relation), ""
            )
        )
    if data.occasion or data.occasion_text:
        occasion = data.occasion_text or OCCASION_LABELS.get(data.occasion or "", "")
        if occasion:
            fields.append(ProfileFieldData("occasion", "场合", occasion, ""))
    if data.budget_min is not None or data.budget_max is not None:
        fields.append(
            ProfileFieldData("budget", "预算", _budget_label(data.budget_min, data.budget_max), "")
        )
    if data.gift_goal:
        fields.append(ProfileFieldData("goal", "目的", data.gift_goal, ""))
    for interest in data.interests:
        fields.append(ProfileFieldData(_interest_field_id(interest), "兴趣", interest, ""))
    for trait in data.traits:
        fields.append(ProfileFieldData(_slug_id("trait", trait), "特点", trait, ""))
    for item in data.already_has:
        fields.append(ProfileFieldData(_slug_id("have", item), "已有", item, ""))
    for item in data.taboos:
        fields.append(ProfileFieldData(_slug_id("taboo", item), "禁忌", item, ""))
    for item in data.wishes:
        fields.append(ProfileFieldData(_slug_id("wish", item), "心愿", item, ""))
    for item in data.gift_style:
        fields.append(ProfileFieldData(_slug_id("style", item), "风格", item, ""))
    return [field.to_dict() for field in _dedupe_fields(fields)]
