"use client";
import { useQuery } from "@tanstack/react-query";
export function useOptionalFeatures() {
 const query = useQuery({ queryKey: ["optional-features"], queryFn: async () => {
  const response = await fetch("/api/ai/capabilities", { cache: "no-store" });
  if (!response.ok) throw new Error("Optional features unavailable");
  const result = await response.json(); return result.data as { text: boolean; transcription: boolean; semanticDiscovery: boolean; storage: boolean; email: boolean };
 }, staleTime: 30_000, retry: false });
 return { text: false, transcription: false, semanticDiscovery: false, storage: false, email: false, ...query.data };
}
