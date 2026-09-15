import { ChangelogPage } from "@/components/changelog/changelog-page";

export const dynamic = "force-dynamic";

export default function ChangelogRoute() {
  return (
    <div className="py-6">
      <ChangelogPage />
    </div>
  );
}
