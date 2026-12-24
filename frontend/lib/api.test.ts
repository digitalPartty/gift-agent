import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAdminStats,
  getCurrentUser,
  parseSseBlock,
  readSseStream,
  sendConversationMessage,
} from "@/lib/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SSE parsing", () => {
  it("parses named JSON events", () => {
    expect(parseSseBlock('event: token\ndata: {"delta":"你好"}')).toEqual({
      event: "token",
      data: { delta: "你好" },
    });
  });

  it("joins multi-line data and keeps unnamed events", () => {
    expect(parseSseBlock('data: {"a":\ndata: 1}')).toEqual({
      event: "message",
      data: { a: 1 },
    });
  });

  it("reads events split across chunks with CRLF boundaries", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'event: token\r\ndata: {"delta":"你',
      '好"}\r\n\r\nevent: done\r\ndata: {"ok":true}\r\n\r\n',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    const events = [];
    for await (const event of readSseStream(new Response(stream))) {
      events.push(event);
    }
    expect(events).toEqual([
      { event: "token", data: { delta: "你好" } },
      { event: "done", data: { ok: true } },
    ]);
  });
});

describe("admin API requests", () => {
  it("sends the admin token header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await getAdminStats("secret-token");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("X-Admin-Token")).toBe("secret-token");
  });
});

describe("user API requests", () => {
  it("includes cookie credentials for auth bootstrap and SSE calls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "u1" }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.close();
            },
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await getCurrentUser();
    await sendConversationMessage("conversation-1", "你好", new AbortController().signal);

    const authInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const sseInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(authInit.credentials).toBe("include");
    expect(sseInit.credentials).toBe("include");
  });
});
