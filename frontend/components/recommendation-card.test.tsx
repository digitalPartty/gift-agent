import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Recommendation } from "@/types/api";
import { DEMO_RECOMMENDATIONS } from "@/lib/mock-data";
import { RecommendationCard } from "./recommendation-card";

const recommendation = DEMO_RECOMMENDATIONS[0] as Recommendation;

describe("RecommendationCard", () => {
  it("renders the gift, price, caution and the evidence control", () => {
    const onHover = vi.fn();
    const onToggle = vi.fn();
    render(
      <ul>
        <RecommendationCard
          recommendation={recommendation}
          index={0}
          active={false}
          onHover={onHover}
          onToggle={onToggle}
          onToggleFavorite={vi.fn().mockResolvedValue(undefined)}
        />
      </ul>,
    );

    expect(screen.getByRole("heading", { name: recommendation.name })).toBeInTheDocument();
    expect(screen.getByText(`¥${recommendation.price}`)).toBeInTheDocument();
    expect(screen.getByText(recommendation.caution)).toBeInTheDocument();

    const phrase = screen.getByRole("button", { name: recommendation.evidence.phrase });
    expect(phrase).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(phrase);
    expect(onToggle).toHaveBeenCalledWith(recommendation.gift_id);
  });

  it("renders the verification note when a source could not be checked", () => {
    render(
      <ul>
        <RecommendationCard
          recommendation={{
            ...recommendation,
            verification: {
              source_verified: false,
              price_verified: false,
              in_stock: null,
              note: "参考方向，未核验价格",
            },
          }}
          index={0}
          active={false}
          onHover={vi.fn()}
          onToggle={vi.fn()}
          onToggleFavorite={vi.fn().mockResolvedValue(undefined)}
        />
      </ul>,
    );

    expect(screen.getByText("参考方向，未核验价格")).toBeInTheDocument();
  });

  it("toggles the favorite state with a heart button", async () => {
    const onToggleFavorite = vi.fn().mockResolvedValue(undefined);
    const onHover = vi.fn();
    const onToggle = vi.fn();
    const { rerender } = render(
      <ul>
        <RecommendationCard
          recommendation={{ ...recommendation, favorite_id: null }}
          index={0}
          active={false}
          onHover={onHover}
          onToggle={onToggle}
          onToggleFavorite={onToggleFavorite}
        />
      </ul>,
    );

    const favoriteButton = screen.getByRole("button", {
      name: `收藏 ${recommendation.name}`,
    });
    expect(favoriteButton).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(favoriteButton);
    expect(onToggleFavorite).toHaveBeenCalledWith(recommendation.id);
    await waitFor(() => expect(favoriteButton).not.toBeDisabled());

    rerender(
      <ul>
        <RecommendationCard
          recommendation={{ ...recommendation, favorite_id: "favorite-1" }}
          index={0}
          active={false}
          onHover={onHover}
          onToggle={onToggle}
          onToggleFavorite={onToggleFavorite}
        />
      </ul>,
    );

    const removeButton = screen.getByRole("button", {
      name: `取消收藏 ${recommendation.name}`,
    });
    expect(removeButton).toHaveAttribute("aria-pressed", "true");
  });
});
