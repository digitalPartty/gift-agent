"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Cpu,
  Gift,
  Heart,
  MessagesSquare,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserAvatar } from "@/components/auth/user-avatar";
import { secondaryButtonClass } from "@/components/auth/form-field";
import { UserMenu } from "@/components/user-menu";
import { AccountConversations } from "@/components/account/account-conversations";
import { AccountFavorites } from "@/components/account/account-favorites";
import { AccountProfile } from "@/components/account/account-profile";
import { AccountRecipients } from "@/components/account/account-recipients";
import { AccountResources } from "@/components/account/account-resources";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

const TABS: {
  id: "account" | "conversations" | "favorites" | "recipients" | "resources";
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "account", label: "账号", icon: UserRound },
  { id: "conversations", label: "我的对话", icon: MessagesSquare },
  { id: "favorites", label: "收藏夹", icon: Heart },
  { id: "recipients", label: "收礼人档案", icon: UsersRound },
  { id: "resources", label: "模型与搜索", icon: Cpu },
];

type TabId = (typeof TABS)[number]["id"];

function isTabId(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function AccountCenter() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: TabId = isTabId(tabParam) ? tabParam : "account";

  if (!user) return null;

  const selectTab = (tab: TabId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/account?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="relative min-h-dvh text-fg">
      <div aria-hidden="true" className="app-wall" />

      <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="返回 Gift Agent 首页"
          className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="icon-tile size-10 shrink-0 rounded-[12px]">
            <Gift className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] leading-tight font-semibold tracking-[-0.02em] text-fg">
              个人中心
            </span>
            <span className="text-[11px] font-medium text-fg3">Gift Agent</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/" aria-label="返回工作台" className={secondaryButtonClass + " px-3 sm:px-4"}>
            <ArrowLeft className="size-4" strokeWidth={1.9} aria-hidden="true" />
            <span className="hidden sm:inline">返回工作台</span>
          </Link>
          <ThemeToggle />
          <UserMenu />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[1180px] px-3 pb-8 sm:px-6 lg:px-8">
        <section className="glass-panel rounded-[28px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <UserAvatar user={user} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-fg3">你的 Gift Agent 账户</p>
              <h1 className="mt-1 text-[25px] leading-tight font-semibold tracking-[-0.03em] break-words text-fg sm:text-[29px]">
                {user.display_name}
              </h1>
              <p className="mt-1.5 text-[13px] break-all text-fg2">{user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold",
                  user.email_verified_at
                    ? "bg-[var(--green-soft)] text-green"
                    : "bg-[var(--warn-soft)] text-warn",
                )}
              >
                <BadgeCheck className="size-4" strokeWidth={2} aria-hidden="true" />
                {user.email_verified_at ? "邮箱已验证" : "邮箱待验证"}
              </span>
            </div>
          </div>
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
          <nav
            className="glass-panel min-w-0 rounded-[24px] p-2 lg:sticky lg:top-4"
            aria-label="个人中心分区"
          >
            <div className="flex gap-1 overflow-x-auto lg:flex-col">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTab(id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "pressable flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-left text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      active
                        ? "bg-[var(--segment-active)] text-fg shadow-sm"
                        : "text-fg2 hover:text-fg",
                    )}
                  >
                    <Icon
                      className={cn("size-4 shrink-0", active ? "text-accent" : "text-fg3")}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>

          <section className="glass-panel min-h-[520px] min-w-0 rounded-[28px] p-4 sm:p-6 lg:p-7">
            {activeTab === "account" && <AccountProfile />}
            {activeTab === "conversations" && <AccountConversations />}
            {activeTab === "favorites" && <AccountFavorites />}
            {activeTab === "recipients" && <AccountRecipients />}
            {activeTab === "resources" && <AccountResources />}
          </section>
        </div>
      </main>
    </div>
  );
}
