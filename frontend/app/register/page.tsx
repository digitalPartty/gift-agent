"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, MailCheck, UserPlus } from "lucide-react";
import { AuthShell, PageLoading } from "@/components/auth/auth-shell";
import {
  Field,
  FormMessage,
  fieldDescribedBy,
  inputClass,
  linkClass,
  primaryButtonClass,
} from "@/components/auth/form-field";
import { useAuth } from "@/hooks/use-auth";
import { describeError, register as registerRequest } from "@/lib/api";
import type { RegisterResponse } from "@/types/api";

interface RegisterErrors {
  invite_code?: string;
  email?: string;
  display_name?: string;
  password?: string;
  form?: string;
}

export default function RegisterPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [inviteCode, setInviteCode] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RegisterResponse | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  if (loading) return <PageLoading message="正在确认登录状态…" />;
  if (user) return <PageLoading message="已登录，正在返回首页…" />;

  const validate = (): RegisterErrors => {
    const next: RegisterErrors = {};
    if (!inviteCode.trim()) next.invite_code = "请输入邀请码";
    const emailValue = email.trim();
    if (!emailValue) next.email = "请输入邮箱";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailValue)) next.email = "请输入有效的邮箱地址";
    const nameValue = displayName.trim();
    if (!nameValue) next.display_name = "请输入昵称";
    else if (nameValue.length > 100) next.display_name = "昵称不能超过 100 个字符";
    if (!password) next.password = "请输入密码";
    else if (password.length < 8) next.password = "密码至少需要 8 位";
    else if (password.length > 128) next.password = "密码不能超过 128 位";
    else if (!password.trim()) next.password = "密码不能全为空白字符";
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const response = await registerRequest({
        invite_code: inviteCode.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        display_name: displayName.trim(),
        password,
      });
      setResult(response);
    } catch (error) {
      setErrors({ form: describeError(error) });
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <AuthShell
        title="检查邮箱"
        description="账号已创建。完成邮箱验证后，就可以登录开始整理礼物提案。"
      >
        <div className="glass-card rounded-[20px] px-4 py-4">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-green">
            <CheckCircle2 className="size-4" strokeWidth={2} aria-hidden="true" />
            注册成功
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">
            验证邮件已发送至{" "}
            <span className="font-medium break-all text-fg">{result.user.email}</span>。
          </p>
        </div>

        {result.dev_verification_url ? (
          <div className="mt-4 rounded-[20px] border border-[var(--glass-border)] bg-[var(--accent-soft)] px-4 py-4">
            <p className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <MailCheck className="size-4 text-accent" strokeWidth={2} aria-hidden="true" />
              邮箱验证链接（开发模式）
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg2">
              开发环境不会发送真实邮件，可以直接打开下面的链接完成验证。
            </p>
            <a
              href={result.dev_verification_url}
              className={linkClass + " mt-2 block text-[12.5px] break-all"}
            >
              打开邮箱验证链接
            </a>
          </div>
        ) : (
          <FormMessage className="mt-4">请前往邮箱，点击邮件中的验证链接完成验证。</FormMessage>
        )}

        <Link href="/login" className={primaryButtonClass + " mt-6 w-full"}>
          去登录
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="创建账号" description="使用管理员提供的邀请码注册。注册后需要验证邮箱。">
      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        {errors.form && (
          <FormMessage tone="error" className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5">
            {errors.form}
          </FormMessage>
        )}
        <Field id="register-invite" label="邀请码" error={errors.invite_code}>
          <input
            id="register-invite"
            name="invite_code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value)}
            aria-invalid={Boolean(errors.invite_code)}
            aria-describedby={fieldDescribedBy("register-invite", errors.invite_code)}
            placeholder="输入管理员发放的邀请码"
            className={inputClass + " font-medium tracking-wide"}
            disabled={submitting}
          />
        </Field>
        <Field id="register-email" label="邮箱" error={errors.email}>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={fieldDescribedBy("register-email", errors.email)}
            placeholder="you@example.com"
            className={inputClass}
            disabled={submitting}
          />
        </Field>
        <Field id="register-name" label="昵称" error={errors.display_name}>
          <input
            id="register-name"
            name="display_name"
            autoComplete="nickname"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-invalid={Boolean(errors.display_name)}
            aria-describedby={fieldDescribedBy("register-name", errors.display_name)}
            placeholder="想被怎么称呼"
            className={inputClass}
            disabled={submitting}
          />
        </Field>
        <Field
          id="register-password"
          label="密码"
          error={errors.password}
          hint="至少 8 位，建议混合字母、数字与符号。"
        >
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={fieldDescribedBy(
              "register-password",
              errors.password,
              "至少 8 位，建议混合字母、数字与符号。",
            )}
            placeholder="设置密码"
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
            <UserPlus className="size-4" strokeWidth={2} aria-hidden="true" />
          )}
          {submitting ? "正在创建账号…" : "创建账号"}
        </button>
      </form>

      <p className="mt-5 text-center text-[13px] text-fg2">
        已有账号？{" "}
        <Link href="/login" className={linkClass}>
          去登录
        </Link>
      </p>
    </AuthShell>
  );
}
