import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pitch Deck & Technical Documentation",
  description:
    "Live QbitX YC-style pitch deck, system architecture, 64-table database whitepaper, API reference, and real-time platform telemetry.",
  openGraph: {
    title: "QbitX Pitch Deck & Technical Documentation",
    description:
      "Explore QbitX architecture, live PostgreSQL feature metrics, API directory, and engineering whitepaper.",
    type: "website",
  },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
