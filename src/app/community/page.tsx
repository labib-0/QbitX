import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { GuildsWidget } from "@/components/student-dashboard/GuildsWidget";

export default function CommunityPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1 container mx-auto px-4 py-12 max-w-6xl space-y-8">
        <div className="space-y-2 border-b border-border pb-6">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-500 font-heading">
            Near-Peer Network &amp; Discussion
          </span>
          <h1 className="text-3xl font-extrabold text-foreground font-heading">
            QbitX Engineering Community
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Join active study guilds, discuss engineering challenges, and collaborate with mentors across Bangladesh and global cohorts.
          </p>
        </div>

        <GuildsWidget />
      </main>
      <Footer />
    </div>
  );
}
