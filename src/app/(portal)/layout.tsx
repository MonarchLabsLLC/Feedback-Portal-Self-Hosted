import { Header } from "@/components/layout/header";
import { AuthGuard } from "@/components/auth-guard";
import { FeedbackAgentProvider } from "@/components/agent-native/feedback-agent-panel";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <FeedbackAgentProvider><div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <AuthGuard>{children}</AuthGuard>
      </main>
    </div></FeedbackAgentProvider>
  );
}
