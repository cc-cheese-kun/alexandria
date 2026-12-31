import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getServerMember } from "@/lib/auth";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Alexandria — Open Knowledge Library for Humans & AI",
  description:
    "One shared knowledge library. Humans read Skills, Ideas, and Experiences here; AI agents query the same library directly via MCP and REST.",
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
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-white text-[#141413]">
        <AuthProvider initialMember={initialMember}>
          <Navbar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
            {children}
          </main>
          <footer className="mt-20 border-t border-[#eae8e1] bg-[#faf9f6]">
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-[#6d6a63] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-serif-editorial text-base font-bold text-[#141413]">
                  Alexandria
                </span>
                <span className="text-[#ccc8be]">·</span>
                <span>One library for humans and AI.</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13.5px]">
                <Link href="/skills" className="hover:text-[#141413]">
                  Skills
                </Link>
                <Link href="/ideas" className="hover:text-[#141413]">
                  Ideas
                </Link>
                <Link href="/experiences" className="hover:text-[#141413]">
                  Experiences
                </Link>
                <span className="text-[#dcd9d0]">|</span>
                <Link href="/agents" className="hover:text-[#141413]">
                  For Agents (MCP / REST)
                </Link>
                <Link href="/llms.txt" className="font-mono-code text-[12.5px] hover:text-[#141413]">
                  /llms.txt
                </Link>
                <Link href="/feed.json" className="font-mono-code text-[12.5px] hover:text-[#141413]">
                  /feed.json
                </Link>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
