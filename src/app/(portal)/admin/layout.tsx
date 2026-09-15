import { requireStaff } from "@/lib/auth";
import { redirect } from "next/navigation";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try { await requireStaff(); } catch { redirect("/login"); }
  return children;
}
