import { describe, expect, it } from "vitest";
import { splitReason } from "./reason";

describe("splitReason", () => {
  it("splits a reason around the grounded phrase", () => {
    expect(splitReason("她一直没买三脚架。", "一直没买三脚架")).toEqual({
      before: "她",
      evidence: "一直没买三脚架",
      after: "。",
    });
  });

  it("keeps the whole reason when the phrase is missing", () => {
    expect(splitReason("没有依据", "不存在的短语")).toEqual({
      before: "没有依据",
      evidence: "",
      after: "",
    });
  });
});
