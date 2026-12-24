import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/noto-sans-sc";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/hooks/use-auth";

export const metadata: Metadata = {
  title: "Gift Agent · 对话式送礼推荐",
  description: "多轮对话了解收礼人，从自建礼物库检索、筛选，给出有理由、有避雷的礼物提案。",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EEF2FA" },
    { media: "(prefers-color-scheme: dark)", color: "#05070F" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full font-sans">
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
