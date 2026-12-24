"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, LoaderCircle, Send } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  Field,
  FormMessage,
  fieldDescribedBy,
  inputClass,
  linkClass,
  primaryButtonClass,
} from "@/components/auth/form-field";
import { describeError, forgotPassword } from "@/lib/api";
import type { ForgotPasswordResponse } from "@/types/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const value = email.trim();
    let nextError = "";
    if (!value) nextError = "请输入邮箱";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) nextError = "请输入有效的邮箱地址";
    setError(nextError);
    setFormError("");
    if (nextError) return;

    setSubmitting(true);
    try {
      setResult(await forgotPassword(value.toLowerCase()));
    } catch (caught) {
      setFormError(describeError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="找回密码" description="输入注册邮箱，我们会发送重置密码的说明。">
      {result ? (
        <div aria-live="polite">
          <div className="glass-card rounded-[20px] px-4 py-4">
            <p className="flex items-center gap-2 text-[14px] font-semibold text-green">
              <CheckCircle2 className="size-4" strokeWidth={2} aria-hidden="true" />
              请检查收件箱
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">
              如果该邮箱已注册，我们已发送重置密码说明。重置链接有有效期，请尽快使用。
            </p>
          </div>

          {result.dev_reset_url && (
            <div className="mt-4 rounded-[20px] border border-[var(--glass-border)] bg-[var(--accent-soft)] px-4 py-4">
              <p className="text-[13px] font-semibold text-fg">重置密码链接（开发模式）</p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg2">
                开发环境不会发送真实邮件，可以直接打开下面的链接设置新密码。
              </p>
              <a
                href={result.dev_reset_url}
                className={linkClass + " mt-2 block text-[12.5px] break-all"}
              >
                打开重置密码链接
              </a>
            </div>
          )}

          <Link href="/login" className={primaryButtonClass + " mt-6 w-full"}>
            返回登录
          </Link>
        </div>
      ) : (
        <>
          <form className="space-y-4" noValidate onSubmit={handleSubmit}>
            {formError && (
              <FormMessage
                tone="error"
                className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
              >
                {formError}
              </FormMessage>
            )}
            <Field id="forgot-email" label="邮箱" error={error}>
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={fieldDescribedBy("forgot-email", error)}
                placeholder="you@example.com"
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
                <Send className="size-4" strokeWidth={2} aria-hidden="true" />
              )}
              {submitting ? "正在发送…" : "发送重置说明"}
            </button>
          </form>
          <p className="mt-5 text-center text-[13px] text-fg2">
            想起密码了？{" "}
            <Link href="/login" className={linkClass}>
              返回登录
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
