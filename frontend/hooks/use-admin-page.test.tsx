import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { useAdminPage } from "@/hooks/use-admin-page";

describe("useAdminPage", () => {
  it("loads data and reloads on demand", async () => {
    const load = vi.fn().mockResolvedValueOnce({ value: 1 }).mockResolvedValueOnce({ value: 2 });
    const onUnauthorized = vi.fn();
    const { result } = renderHook(() => useAdminPage({ token: "token", load, onUnauthorized }));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ value: 1 });

    act(() => result.current.reload());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual({ value: 2 }));
  });

  it("reports 401 through the unauthorized callback", async () => {
    const onUnauthorized = vi.fn();
    const { result } = renderHook(() =>
      useAdminPage({
        token: "token",
        load: vi.fn().mockRejectedValue(new ApiError(401, "expired")),
        onUnauthorized,
      }),
    );

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledOnce());
    expect(result.current.error).toBeNull();
  });

  it("shows loading when the request key changes", async () => {
    let resolveNext: (value: { value: number }) => void = () => {};
    const load = vi
      .fn()
      .mockResolvedValueOnce({ value: 1 })
      .mockImplementationOnce(
        () =>
          new Promise<{ value: number }>((resolve) => {
            resolveNext = resolve;
          }),
      );
    const onUnauthorized = vi.fn();
    const { result, rerender } = renderHook(
      ({ key }) => useAdminPage({ token: "token", key, load, onUnauthorized }),
      { initialProps: { key: "first" } },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender({ key: "second" });
    expect(result.current.loading).toBe(true);

    await act(async () => resolveNext({ value: 2 }));
    await waitFor(() => expect(result.current.data).toEqual({ value: 2 }));
  });
});
