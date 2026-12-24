"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BarChart3,
  Bot,
  Gift as GiftIcon,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  MessagesSquare,
  Search,
  ShieldCheck,
  Ticket,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ConversationDialog } from "@/components/admin/conversation-dialog";
import { ConversationsPanel } from "@/components/admin/conversations-panel";
import { GiftsPanel } from "@/components/admin/gifts-panel";
import { InvitesPanel } from "@/components/admin/invites-panel";
import { ModelSettingsPanel } from "@/components/admin/model-settings-panel";
import { OverviewPanel } from "@/components/admin/overview-panel";
import { RecommendationsPanel } from "@/components/admin/recommendations-panel";
import { RecipientsPanel } from "@/components/admin/recipients-panel";
import { SearchProvidersPanel } from "@/components/admin/search-providers-panel";
import { UsersPanel } from "@/components/admin/users-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  CONTROL_CLASS,
  DEFAULT_ADMIN_VIEW,
  type AdminNavigation,
  type AdminTab,
  type AdminView,
} from "@/components/admin/admin-shared";
import { describeError, getAdminStats, getStoredAdminToken, storeAdminToken } from "@/lib/api";

const TABS: { id: AdminTab; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "概览", icon: LayoutDashboard },
  { id: "gifts", label: "礼物库", icon: GiftIcon },
  { id: "conversations", label: "会话记录", icon: MessagesSquare },
  { id: "recommendations", label: "推荐记录", icon: BarChart3 },
  { id: "recipients", label: "收礼人档案", icon: Users },
  { id: "models", label: "模型", icon: Bot },
  { id: "users", label: "用户与授权", icon: UserCog },
  { id: "invites", label: "邀请码", icon: Ticket },
  { id: "search", label: "平台搜索资源", icon: Search },
];

export function AdminConsole() {
  const [token, setToken] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [loginPending, setLoginPending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [view, setView] = useState<AdminView>(DEFAULT_ADMIN_VIEW);
  const [conversationDialogOpen, setConversationDialogOpen] = useState(false);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  const logout = useCallback((message: string | null = null) => {
    storeAdminToken("");
    setToken(null);
    setTokenInput("");
    setConversationDialogOpen(false);
    setSelectedConversationId(null);
    setView({ ...DEFAULT_ADMIN_VIEW });
    setAuthError(message);
  }, []);

  useEffect(() => {
    const stored = getStoredAdminToken();
    if (!stored) return;
    let cancelled = false;
    void (async () => {
      try {
        await getAdminStats(stored);
        if (cancelled) return;
        setToken(stored);
      } catch {
        if (cancelled) return;
        storeAdminToken("");
        setAuthError("保存的管理密钥已失效，请重新输入。");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const nav = mobileNavRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [token, view.tab]);

  const navigate = useCallback((next: AdminNavigation) => {
    setView((previous) => ({ ...previous, ...next }));
  }, []);

  const openConversation = useCallback((conversationId: string) => {
    setSelectedConversationId(conversationId);
    setConversationDialogOpen(true);
  }, []);

  const closeConversation = useCallback(() => {
    setConversationDialogOpen(false);
    setSelectedConversationId(null);
  }, []);

  const handleUnauthorized = useCallback(() => logout("管理密钥已失效，请重新登录。"), [logout]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const candidate = tokenInput.trim();
    if (!candidate) {
      setAuthError("请输入管理密钥。");
      return;
    }
    setLoginPending(true);
    setAuthError(null);
    try {
      await getAdminStats(candidate);
      storeAdminToken(candidate);
      setToken(candidate);
      setView({ ...DEFAULT_ADMIN_VIEW });
    } catch (error) {
      setAuthError(describeError(error));
    } finally {
      setLoginPending(false);
    }
  };

  if (!token) {
    return (
      <div className="relative flex min-h-dvh flex-col overflow-hidden text-fg">
        <div aria-hidden="true" className="app-wall" />
        <header className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="icon-tile size-10 shrink-0 rounded-[12px]">
              <GiftIcon className="size-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">
                Gift Agent
              </span>
              <span className="text-[11px] font-medium text-fg3">运营后台</span>
            </span>
          </Link>
          <ThemeToggle />
        </header>

        <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
          <section className="glass-panel w-full max-w-[460px] rounded-[28px] p-6 sm:p-8">
            <span className="icon-tile size-11 rounded-[13px]">
              <ShieldCheck className="size-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <p className="mt-5 text-[11px] font-semibold tracking-[0.14em] text-accent">
              ADMIN CONSOLE
            </p>
            <h1 className="mt-2 text-[32px] leading-tight font-semibold tracking-[-0.04em] text-fg">
              管理后台
            </h1>
            <p className="mt-2.5 text-[14px] leading-relaxed text-fg2">
              输入后端 `.env` 里的 `ADMIN_API_KEY`。密钥只保存在当前标签页，关闭后自动清除。
            </p>

            {authError && (
              <p
                role="alert"
                className="mt-5 rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-3 text-[13px] leading-relaxed text-warn"
              >
                {authError}
              </p>
            )}

            <form className="mt-6 space-y-4" onSubmit={handleLogin}>
              <div>
                <label
                  htmlFor="admin-token"
                  className="mb-1.5 block text-[12px] font-medium text-fg2"
                >
                  管理密钥
                </label>
                <input
                  id="admin-token"
                  type="password"
                  autoComplete="current-password"
                  value={tokenInput}
                  onChange={(event) => setTokenInput(event.target.value)}
                  placeholder="ADMIN_API_KEY"
                  className={CONTROL_CLASS}
                />
              </div>
              <button
                type="submit"
                disabled={loginPending}
                className="pressable inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-accent-fill px-5 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loginPending && (
                  <LoaderCircle
                    className="size-4 animate-spin motion-reduce:animate-none"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
                进入后台
              </button>
            </form>

            <Link
              href="/"
              className="mt-6 inline-flex min-h-11 items-center gap-1.5 rounded-full text-[12.5px] font-medium text-fg3 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <ArrowLeft className="size-3.5" strokeWidth={2} aria-hidden="true" />
              返回聊天
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden text-fg">
      <div aria-hidden="true" className="app-wall" />
      <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <span className="icon-tile size-10 shrink-0 rounded-[12px]">
            <GiftIcon className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Gift Agent</span>
            <span className="text-[11px] font-medium text-fg3">运营后台</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/"
            aria-label="返回前台"
            className="pressable glass-pill inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="size-4" strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">返回前台</span>
          </Link>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => logout()}
            aria-label="退出管理后台"
            className="pressable glass-pill inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <LogOut className="size-4" strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">退出</span>
          </button>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-3 pb-3 sm:px-4 sm:pb-4 lg:px-6 lg:pb-6">
        <nav
          ref={mobileNavRef}
          aria-label="后台导航"
          className="glass-pill mx-auto mb-3 flex w-full max-w-[520px] shrink-0 [scrollbar-width:none] items-center gap-1 overflow-x-auto rounded-full p-1 lg:hidden [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={view.tab === id ? "page" : undefined}
              onClick={() => navigate({ tab: id })}
              className={
                view.tab === id
                  ? "pressable flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--segment-active)] px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-fg shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  : "pressable flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium whitespace-nowrap text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              }
            >
              <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 gap-4 lg:gap-5">
          <aside className="glass-panel hidden w-56 shrink-0 flex-col rounded-[28px] p-2.5 lg:flex">
            <nav
              aria-label="后台导航"
              className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto"
            >
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={view.tab === id ? "page" : undefined}
                  onClick={() => navigate({ tab: id })}
                  className={
                    view.tab === id
                      ? "pressable flex min-h-11 items-center gap-2.5 rounded-full bg-[var(--segment-active)] px-4 text-left text-[13px] font-semibold text-fg shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      : "pressable flex min-h-11 items-center gap-2.5 rounded-full px-4 text-left text-[13px] font-medium text-fg2 hover:bg-[var(--glass-card)] hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  }
                >
                  <Icon className="size-4" strokeWidth={1.9} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
            <div className="mt-3 shrink-0 rounded-[18px] bg-[var(--accent-soft)] p-3.5 text-[12px] leading-relaxed text-fg2">
              <p className="flex items-center gap-1.5 font-semibold text-accent">
                <ShieldCheck className="size-3.5" strokeWidth={2} aria-hidden="true" />
                管理会话
              </p>
              <p className="mt-1.5">密钥仅保存在当前标签页，关闭后自动失效。</p>
            </div>
          </aside>

          <main
            id="admin-panel"
            className="glass-panel min-h-0 min-w-0 flex-1 overflow-hidden rounded-[28px]"
          >
            <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
              {view.tab === "overview" && (
                <OverviewPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  onNavigate={navigate}
                  onOpenConversation={openConversation}
                />
              )}
              {view.tab === "gifts" && (
                <GiftsPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  query={view.giftQuery}
                  status={view.giftStatus}
                  onFilterChange={(giftQuery, giftStatus) =>
                    navigate({ tab: "gifts", giftQuery, giftStatus })
                  }
                />
              )}
              {view.tab === "conversations" && (
                <ConversationsPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  query={view.conversationQuery}
                  stage={view.conversationStage}
                  onFilterChange={(conversationQuery, conversationStage) =>
                    navigate({ tab: "conversations", conversationQuery, conversationStage })
                  }
                  onOpenConversation={openConversation}
                />
              )}
              {view.tab === "recommendations" && (
                <RecommendationsPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  query={view.recommendationQuery}
                  onFilterChange={(recommendationQuery) =>
                    navigate({ tab: "recommendations", recommendationQuery })
                  }
                  onOpenConversation={openConversation}
                />
              )}
              {view.tab === "recipients" && (
                <RecipientsPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  query={view.recipientQuery}
                  onFilterChange={(recipientQuery) =>
                    navigate({ tab: "recipients", recipientQuery })
                  }
                />
              )}
              {view.tab === "models" && (
                <ModelSettingsPanel token={token} onUnauthorized={handleUnauthorized} />
              )}
              {view.tab === "users" && (
                <UsersPanel
                  token={token}
                  onUnauthorized={handleUnauthorized}
                  query={view.userQuery}
                  onFilterChange={(userQuery) => navigate({ tab: "users", userQuery })}
                />
              )}
              {view.tab === "invites" && (
                <InvitesPanel token={token} onUnauthorized={handleUnauthorized} />
              )}
              {view.tab === "search" && (
                <SearchProvidersPanel token={token} onUnauthorized={handleUnauthorized} />
              )}
            </div>
          </main>
        </div>
      </div>

      {conversationDialogOpen && selectedConversationId && (
        <ConversationDialog
          key={selectedConversationId}
          token={token}
          conversationId={selectedConversationId}
          onClose={closeConversation}
        />
      )}
    </div>
  );
}
