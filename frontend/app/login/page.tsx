"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogIn } from "lucide-react";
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
import { describeError, login as loginRequest } from "@/lib/api";

interface LoginErrors {
  email?: string;
  password?: string;
  form?: string;
}

export default function LoginPage() {
  const { user, loading, refresh } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<LoginErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  if (loading) return <PageLoading message="正在确认登录状态…" />;
  if (user) return <PageLoading message="已登录，正在返回首页…" />;

  const validate = (): LoginErrors => {
    const next: LoginErrors = {};
    const value = email.trim();
    if (!value) next.email = "请输入邮箱";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) next.email = "请输入有效的邮箱地址";
    if (!password) next.password = "请输入密码";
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
      await loginRequest(email.trim().toLowerCase(), password);
      const current = await refresh();
      if (!current) throw new Error("登录成功，但无法读取当前用户，请稍后重试");
      router.replace("/");
    } catch (error) {
      setErrors({ form: describeError(error) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="登录" description="继续你的礼物提案，把在意的线索都找回来。">
      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        {errors.form && (
          <FormMessage tone="error" className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5">
            {errors.form}
          </FormMessage>
        )}
        <Field id="login-email" label="邮箱" error={errors.email}>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={fieldDescribedBy("login-email", errors.email)}
            placeholder="you@example.com"
            className={inputClass}
            disabled={submitting}
          />
        </Field>
        <Field id="login-password" label="密码" error={errors.password}>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={fieldDescribedBy("login-password", errors.password)}
            placeholder="输入密码"
            className={inputClass}
            disabled={submitting}
          />
        </Field>

        <div className="flex justify-end">
          <Link href="/forgot-password" className={linkClass + " text-[12.5px]"}>
            忘记密码？
          </Link>
        </div>

        <button type="submit" disabled={submitting} className={primaryButtonClass + " w-full"}>
          {submitting ? (
            <LoaderCircle
              className="size-4 animate-spin motion-reduce:animate-none"
              strokeWidth={2}
              aria-hidden="true"
            />
          ) : (
            <LogIn className="size-4" strokeWidth={2} aria-hidden="true" />
          )}
          {submitting ? "正在登录…" : "登录"}
        </button>
      </form>

      <p className="mt-5 text-center text-[13px] text-fg2">
        还没有账号？{" "}
        <Link href="/register" className={linkClass}>
          使用邀请码注册
        </Link>
      </p>
    </AuthShell>
  );
}
