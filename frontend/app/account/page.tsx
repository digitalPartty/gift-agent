"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { PageLoading } from "@/components/auth/auth-shell";
import { AccountCenter } from "@/components/account/account-center";

export default function AccountPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading message="正在加载个人中心…" />}>
        <AccountCenter />
      </Suspense>
    </AuthGuard>
  );
}
