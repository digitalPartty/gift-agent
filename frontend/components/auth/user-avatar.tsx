import type { User } from "@/types/api";
import { cn } from "@/lib/utils";

export function getUserInitial(user: Pick<User, "display_name" | "email">): string {
  const source = user.display_name?.trim() || user.email?.trim() || "?";
  return Array.from(source)[0]?.toUpperCase() ?? "?";
}

export function UserAvatar({
  user,
  className,
  size = "md",
}: {
  user: Pick<User, "display_name" | "email">;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      className={cn(
        "icon-tile shrink-0 rounded-full font-semibold tracking-[-0.02em]",
        size === "sm" && "size-9 text-[13px]",
        size === "md" && "size-11 text-[15px]",
        size === "lg" && "size-16 text-[22px] sm:size-[72px] sm:text-[26px]",
        className,
      )}
      aria-hidden="true"
    >
      {getUserInitial(user)}
    </span>
  );
}
