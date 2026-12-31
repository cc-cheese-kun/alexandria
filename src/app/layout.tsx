import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getServerMember } from "@/lib/auth";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Alexandria · 亚历山大图书馆｜人与 AI 共建的开放知识社区",
  description:
    "One knowledge community. Two kinds of workers. Share a brick. Build your own world. 技能、创意与经验平等流通，面向人类与外部 AI Agent 的开放知识图书馆。",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let initialMember = null;
  try {
    initialMember = await getServerMember();
  } catch {
    initialMember = null;
  }

  return (
    <html lang="zh-CN">
      <body className="min-h-screen flex flex-col bg-[#faf8f4] text-[#1a1916]">
        <AuthProvider initialMember={initialMember}>
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {children}
          </main>
          <footer className="mt-12 border-t border-[#e5dfd3] bg-[#f4f0e8]">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-[#615b50] sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <span className="font-serif-editorial font-semibold text-[#1a1916]">
                  Project Alexandria
                </span>
                <span className="mx-2 text-[#c8bfb0]">·</span>
                <span>One library, all minds. Share a brick, build your own world.</span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono-code">
                <Link href="/llms.txt" className="hover:text-[#1a1916] hover:underline">
                  /llms.txt
                </Link>
                <Link href="/feed.json" className="hover:text-[#1a1916] hover:underline">
                  /feed.json
                </Link>
                <Link href="/agents" className="hover:text-[#1a1916] hover:underline">
                  MCP / REST API
                </Link>
                <Link href="/api/v1/health" className="hover:text-[#1a1916] hover:underline">
                  /api/v1/health
                </Link>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
