"use client";

import { useState, type FormEvent } from "react";
import { BadgeCheck, KeyRound, Mail, Save, UserRound } from "lucide-react";
import {
  Field,
  FormMessage,
  fieldDescribedBy,
  inputClass,
  primaryButtonClass,
} from "@/components/auth/form-field";
import { useAuth } from "@/hooks/use-auth";
import { changePassword, describeError, updateMe } from "@/lib/api";
import { cn } from "@/lib/utils";

type Feedback = { tone: "success" | "error"; text: string } | null;

export function AccountProfile() {
  const { user, refresh } = useAuth();
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [nameError, setNameError] = useState("");
  const [nameFeedback, setNameFeedback] = useState<Feedback>(null);
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
    form?: string;
  }>({});
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  if (!user) return null;

  const handleNameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingName) return;
    const value = displayName.trim();
    if (!value) {
      setNameError("请输入昵称");
      return;
    }
    if (value.length > 100) {
      setNameError("昵称不能超过 100 个字符");
      return;
    }

    setNameError("");
    setNameFeedback(null);
    setSavingName(true);
    try {
      const updated = await updateMe({ display_name: value });
      setDisplayName(updated.display_name);
      await refresh();
      setNameFeedback({ tone: "success", text: "昵称已更新。" });
    } catch (error) {
      setNameFeedback({ tone: "error", text: describeError(error) });
    } finally {
      setSavingName(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingPassword) return;

    const nextErrors: typeof passwordErrors = {};
    if (!currentPassword) nextErrors.current = "请输入当前密码";
    if (!newPassword) nextErrors.next = "请输入新密码";
    else if (newPassword.length < 8) nextErrors.next = "新密码至少需要 8 位";
    else if (newPassword.length > 128) nextErrors.next = "新密码不能超过 128 位";
    else if (!newPassword.trim()) nextErrors.next = "新密码不能全为空白字符";
    else if (newPassword === currentPassword) nextErrors.next = "新密码不能与当前密码相同";
    if (!confirmPassword) nextErrors.confirm = "请再次输入新密码";
    else if (confirmPassword !== newPassword) nextErrors.confirm = "两次输入的新密码不一致";

    setPasswordErrors(nextErrors);
    setPasswordFeedback(null);
    if (Object.keys(nextErrors).length > 0) return;

    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({ tone: "success", text: "密码已更新，下次登录请使用新密码。" });
    } catch (error) {
      setPasswordErrors({ form: describeError(error) });
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        className="glass-card min-w-0 rounded-[22px] p-4 sm:p-5"
        aria-labelledby="profile-heading"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="profile-heading"
              className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-fg"
            >
              <UserRound className="size-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
              账号资料
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-fg2">
              昵称会显示在顶栏，也用于生成头像首字母。
            </p>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold",
              user.email_verified_at
                ? "bg-[var(--green-soft)] text-green"
                : "bg-[var(--warn-soft)] text-warn",
            )}
          >
            {user.email_verified_at ? (
              <BadgeCheck className="size-3.5" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Mail className="size-3.5" strokeWidth={2} aria-hidden="true" />
            )}
            {user.email_verified_at ? "邮箱已验证" : "邮箱待验证"}
          </span>
        </div>

        <form className="mt-4 space-y-4" noValidate onSubmit={handleNameSubmit}>
          <Field id="account-display-name" label="昵称" error={nameError}>
            <input
              id="account-display-name"
              name="display_name"
              autoComplete="nickname"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              aria-invalid={Boolean(nameError)}
              aria-describedby={fieldDescribedBy("account-display-name", nameError)}
              className={inputClass}
              disabled={savingName}
            />
          </Field>
          <Field id="account-email" label="邮箱" hint="邮箱用于登录与通知，暂不支持修改。">
            <input
              id="account-email"
              name="email"
              type="email"
              value={user.email}
              readOnly
              aria-readonly="true"
              aria-describedby="account-email-hint"
              className={inputClass + " cursor-default opacity-80"}
            />
          </Field>
          {nameFeedback && <FormMessage tone={nameFeedback.tone}>{nameFeedback.text}</FormMessage>}
          <button type="submit" disabled={savingName} className={primaryButtonClass}>
            <Save className="size-4" strokeWidth={2} aria-hidden="true" />
            {savingName ? "正在保存…" : "保存昵称"}
          </button>
        </form>
      </section>

      <section
        className="glass-card min-w-0 rounded-[22px] p-4 sm:p-5"
        aria-labelledby="password-heading"
      >
        <h2
          id="password-heading"
          className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.01em] text-fg"
        >
          <KeyRound className="size-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
          修改密码
        </h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-fg2">
          新密码至少 8 位。修改成功后，下次登录请使用新密码。
        </p>

        <form className="mt-4 space-y-4" noValidate onSubmit={handlePasswordSubmit}>
          {passwordErrors.form && (
            <FormMessage
              tone="error"
              className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
            >
              {passwordErrors.form}
            </FormMessage>
          )}
          <Field id="account-current-password" label="当前密码" error={passwordErrors.current}>
            <input
              id="account-current-password"
              name="current_password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              aria-invalid={Boolean(passwordErrors.current)}
              aria-describedby={fieldDescribedBy(
                "account-current-password",
                passwordErrors.current,
              )}
              className={inputClass}
              disabled={changingPassword}
            />
          </Field>
          <Field id="account-new-password" label="新密码" error={passwordErrors.next}>
            <input
              id="account-new-password"
              name="new_password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-invalid={Boolean(passwordErrors.next)}
              aria-describedby={fieldDescribedBy("account-new-password", passwordErrors.next)}
              className={inputClass}
              disabled={changingPassword}
            />
          </Field>
          <Field id="account-confirm-password" label="确认新密码" error={passwordErrors.confirm}>
            <input
              id="account-confirm-password"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              aria-invalid={Boolean(passwordErrors.confirm)}
              aria-describedby={fieldDescribedBy(
                "account-confirm-password",
                passwordErrors.confirm,
              )}
              className={inputClass}
              disabled={changingPassword}
            />
          </Field>
          {passwordFeedback && (
            <FormMessage tone={passwordFeedback.tone}>{passwordFeedback.text}</FormMessage>
          )}
          <button type="submit" disabled={changingPassword} className={primaryButtonClass}>
            <KeyRound className="size-4" strokeWidth={2} aria-hidden="true" />
            {changingPassword ? "正在更新…" : "更新密码"}
          </button>
        </form>
      </section>
    </div>
  );
}
