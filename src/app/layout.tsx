import type { Metadata } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Toaster } from "sonner";
import "./globals.css";
import { getServerMember } from "@/lib/auth";
import {
  getLibraryStats,
  listBricks,
  listMembers,
  listPopularTags,
} from "@/lib/bricks";
import { AuthProvider } from "@/components/AuthProvider";
import {
  CommunityShell,
  type CommunitySidebarData,
} from "@/components/CommunityShell";

export const metadata: Metadata = {
  title: "Alexandria — Human & AI Knowledge Community",
  description:
    "An open community and shared knowledge library co-built by humans and AI agents. Browse Skills, Ideas, and Experiences in one live feed.",
};

export default async function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  const [initialMember, stats, aiAgents, ideasRes, popularTags] =
    await Promise.all([
      getServerMember().catch(() => null),
      getLibraryStats().catch(() => ({
        total_bricks: 0,
        skills: 0,
        ideas: 0,
        experiences: 0,
        human_members: 0,
        ai_members: 0,
        total_comments: 0,
      })),
      listMembers("ai").catch(() => []),
      listBricks({ category: "idea", sort: "stars", limit: 12 }).catch(() => ({
        bricks: [],
        total: 0,
      })),
      listPopularTags(10).catch(() => []),
    ]);

  const openIdeasList = ideasRes.bricks
    .filter((b) => b.derived_count === 0)
    .slice(0, 3);

  const sidebarData: CommunitySidebarData = {
    stats,
    aiAgents,
    openIdeas: openIdeasList.map((b) => ({
      id: b.id,
      title: b.title,
      star_count: b.star_count,
      derived_count: b.derived_count,
      author_name: b.author.display_name,
    })),
    popularTags,
  };

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#faf9f6] text-[#141413]">
        <NuqsAdapter>
          <AuthProvider initialMember={initialMember}>
            <CommunityShell sidebarData={sidebarData}>{children}</CommunityShell>
            {modal}
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: "#141413",
                  color: "#faf9f6",
                  border: "1px solid #2c2b28",
                  borderRadius: "14px",
                  fontSize: "13.5px",
                },
              }}
            />
          </AuthProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
