"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, LoaderCircle, TriangleAlert } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { linkClass, primaryButtonClass } from "@/components/auth/form-field";
import { describeError, verifyEmail } from "@/lib/api";

type VerifyState = "checking" | "success" | "error";

export default function VerifyEmailPage() {
  const [status, setStatus] = useState<VerifyState>("checking");
  const [message, setMessage] = useState("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const check = async () => {
      const token = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
      if (!token) {
        await Promise.resolve();
        setStatus("error");
        setMessage("验证链接缺少 token，请从邮件中重新打开完整链接。");
        return;
      }
      try {
        await verifyEmail(token);
        setStatus("success");
      } catch (error) {
        setStatus("error");
        setMessage(describeError(error));
      }
    };
    void check();
  }, []);

  return (
    <AuthShell title="验证邮箱" description="验证完成后，就可以用注册邮箱登录 Gift Agent。">
      <div aria-live="polite">
        {status === "checking" && (
          <div className="flex items-center gap-2.5 text-[13.5px] text-fg2" role="status">
            <LoaderCircle
              className="size-4 animate-spin text-accent motion-reduce:animate-none"
              strokeWidth={2}
              aria-hidden="true"
            />
            正在验证邮箱…
          </div>
        )}

        {status === "success" && (
          <div className="glass-card rounded-[20px] px-4 py-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-green">
              <CheckCircle2 className="size-5" strokeWidth={2} aria-hidden="true" />
              邮箱验证成功
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">
              现在可以登录，开始整理你的第一份礼物提案。
            </p>
          </div>
        )}

        {status === "error" && (
          <div className="glass-card rounded-[20px] px-4 py-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-warn">
              <TriangleAlert className="size-5" strokeWidth={2} aria-hidden="true" />
              验证失败
            </p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-fg2">
              {message || "验证链接无效或已过期。"}
            </p>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-3">
        <Link href="/login" className={primaryButtonClass + " w-full"}>
          去登录
        </Link>
        {status === "error" && (
          <p className="text-center text-[12.5px] leading-relaxed text-fg3">
            验证链接可能已过期，可以返回登录页重新获取验证邮件，或{" "}
            <Link href="/register" className={linkClass}>
              重新注册
            </Link>
            。
          </p>
        )}
      </div>
    </AuthShell>
  );
}
