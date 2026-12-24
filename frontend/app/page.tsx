"use client";

import { AuthGuard } from "@/components/auth/auth-guard";
import { GiftWorkbench } from "@/components/gift-workbench";

export default function Home() {
  return (
    <AuthGuard>
      <GiftWorkbench />
    </AuthGuard>
  );
}
