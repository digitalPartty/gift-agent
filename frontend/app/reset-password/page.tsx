"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, LoaderCircle, TriangleAlert } from "lucide-react";
import { AuthShell, PageLoading } from "@/components/auth/auth-shell";
import {
  Field,
  FormMessage,
  fieldDescribedBy,
  inputClass,
  linkClass,
  primaryButtonClass,
} from "@/components/auth/form-field";
import { describeError, resetPassword } from "@/lib/api";

interface ResetErrors {
  new_password?: string;
  confirm_password?: string;
  form?: string;
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<PageLoading message="正在读取重置链接…" />}>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || null;
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<ResetErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const validate = (): ResetErrors => {
    const next: ResetErrors = {};
    if (!newPassword) next.new_password = "请输入新密码";
    else if (newPassword.length < 8) next.new_password = "密码至少需要 8 位";
    else if (newPassword.length > 128) next.new_password = "密码不能超过 128 位";
    else if (!newPassword.trim()) next.new_password = "密码不能全为空白字符";
    if (!confirmPassword) next.confirm_password = "请再次输入新密码";
    else if (confirmPassword !== newPassword) next.confirm_password = "两次输入的密码不一致";
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || submitting) return;
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await resetPassword(token, newPassword);
      setDone(true);
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      setErrors({ form: describeError(error) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="设置新密码" description="重置后请使用新密码登录。">
      {!token ? (
        <div>
          <div className="glass-card rounded-[20px] px-4 py-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-warn">
              <TriangleAlert className="size-5" strokeWidth={2} aria-hidden="true" />
              重置链接无效
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">
              链接缺少 token，请重新获取重置密码说明。
            </p>
          </div>
          <div className="mt-6 space-y-3">
            <Link href="/forgot-password" className={primaryButtonClass + " w-full"}>
              重新获取重置链接
            </Link>
            <p className="text-center text-[13px] text-fg2">
              <Link href="/login" className={linkClass}>
                返回登录
              </Link>
            </p>
          </div>
        </div>
      ) : done ? (
        <div aria-live="polite">
          <div className="glass-card rounded-[20px] px-4 py-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-green">
              <CheckCircle2 className="size-5" strokeWidth={2} aria-hidden="true" />
              密码已重置
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">现在可以使用新密码登录。</p>
          </div>
          <Link href="/login" className={primaryButtonClass + " mt-6 w-full"}>
            去登录
          </Link>
        </div>
      ) : (
        <>
          <form className="space-y-4" noValidate onSubmit={handleSubmit}>
            {errors.form && (
              <FormMessage
                tone="error"
                className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
              >
                {errors.form}
              </FormMessage>
            )}
            <Field
              id="reset-password"
              label="新密码"
              error={errors.new_password}
              hint="至少 8 位，建议混合字母、数字与符号。"
            >
              <input
                id="reset-password"
                name="new_password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                aria-invalid={Boolean(errors.new_password)}
                aria-describedby={fieldDescribedBy(
                  "reset-password",
                  errors.new_password,
                  "至少 8 位，建议混合字母、数字与符号。",
                )}
                placeholder="输入新密码"
                className={inputClass}
                disabled={submitting}
              />
            </Field>
            <Field id="reset-confirm" label="确认新密码" error={errors.confirm_password}>
              <input
                id="reset-confirm"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                aria-invalid={Boolean(errors.confirm_password)}
                aria-describedby={fieldDescribedBy("reset-confirm", errors.confirm_password)}
                placeholder="再次输入新密码"
                className={inputClass}
                disabled={submitting}
              />
            </Field>
            <button type="submit" disabled={submitting} className={primaryButtonClass + " w-full"}>
              {submitting ? (
                <LoaderCircle
                  className="size-4 animate-spin motion-reduce:animate-none"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : (
                <KeyRound className="size-4" strokeWidth={2} aria-hidden="true" />
              )}
              {submitting ? "正在重置…" : "重置密码"}
            </button>
          </form>
          <p className="mt-5 text-center text-[13px] text-fg2">
            <Link href="/login" className={linkClass}>
              返回登录
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
