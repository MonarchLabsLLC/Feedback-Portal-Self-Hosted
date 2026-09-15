import type { Metadata } from "next";
import { LandingContent } from "./landing-content";

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_PORTAL_NAME || "Feedback Portal",
  description:
    "Report bugs, request features, and follow progress in your feedback community.",
};

export default function LandingPage() {
  return <LandingContent />;
}
