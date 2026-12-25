import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pitch Deck & Technical Documentation",
  description:
    "Minimalistic live QbitX YC-style pitch deck, 74-table architecture whitepaper, API reference, dual-interface AI systems telemetry, and RAG evaluation benchmarks.",
  openGraph: {
    title: "QbitX Pitch Deck & Technical Documentation",
    description:
      "Explore QbitX architecture, dual-interface AI Mentor & Learner Memory, Hybrid RAG benchmarks, API directory, and live system telemetry.",
    type: "website",
  },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
