import json

from app.api.sse import split_text_chunks, sse_event


def test_sse_event_is_json_and_newline_delimited():
    payload = sse_event("token", {"delta": "你好\n世界"})
    assert payload.startswith("event: token\ndata: ")
    assert payload.endswith("\n\n")
    data_line = payload.splitlines()[1]
    assert json.loads(data_line.removeprefix("data: ")) == {"delta": "你好\n世界"}


def test_split_text_chunks_keeps_punctuation_and_text():
    chunks = split_text_chunks("够了。理由在这里！")
    assert chunks == list("够了。理由在这里！")
    assert "".join(chunks) == "够了。理由在这里！"
