"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowUpRight, Clock, Gauge } from "lucide-react"

const projects = [
  {
    title: "Autonomous AI Code Reviewer Platform",
    description: "Ingest GitHub commits, analyze diffs against strict Zod schemas, and stream structured findings with mentor overrides.",
    difficulty: "Intermediate",
    duration: "25 Hours",
    tech: ["Next.js", "TypeScript", "Drizzle ORM", "Google Gemini"],
    color: "from-blue-500/20 to-cyan-500/20",
  },
  {
    title: "bKash / Nagad Real-Time Payment Ledger",
    description: "ACID double-entry digital wallet simulator featuring transactional row locks and idempotent HMAC webhook reconciliation.",
    difficulty: "Intermediate",
    duration: "30 Hours",
    tech: ["Next.js", "PostgreSQL", "ACID Transactions", "Webhooks"],
    color: "from-purple-500/20 to-pink-500/20",
  },
  {
    title: "Dhaka Smart Traffic Flow Optimizer",
    description: "Compute optimal multi-hop transit paths across urban intersections using weighted graphs, Dijkstra, and A* search.",
    difficulty: "Advanced",
    duration: "40 Hours",
    tech: ["Python", "Graph Theory", "A* Search", "FastAPI"],
    color: "from-emerald-500/20 to-teal-500/20",
  },
  {
    title: "Distributed Key-Value Cache Engine",
    description: "Design an O(1) LRU eviction cache with TTL expiration and replication consensus tests.",
    difficulty: "Advanced",
    duration: "35 Hours",
    tech: ["TypeScript", "Node.js", "Docker", "Algorithms"],
    color: "from-red-500/20 to-orange-500/20",
  },
  {
    title: "AI-Powered Bangla OCR Digitizer",
    description: "Convert scanned Bengali documents into searchable structured Markdown with adaptive thresholding and LLM review.",
    difficulty: "Intermediate",
    duration: "28 Hours",
    tech: ["Next.js", "TypeScript", "Gemini Vision", "Tesseract"],
    color: "from-cyan-500/20 to-blue-500/20",
  },
  {
    title: "Grocery Inventory & Logistics Hub",
    description: "Normalized inventory schema with atomic stock reservation, FIFO warehouse dispatching, and live delivery tracking.",
    difficulty: "Beginner",
    duration: "20 Hours",
    tech: ["React", "TypeScript", "PostgreSQL", "Drizzle ORM"],
    color: "from-amber-500/20 to-yellow-500/20",
  },
]

export function ProjectsSection() {
  return (
    <section id="projects" className="py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 space-y-4 md:space-y-0">
          <div className="space-y-4 max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
              Milestone-Verified Capstones
            </h2>
            <p className="text-muted-foreground text-lg">
              Build systems modeled on real fintech, AI, distributed cache, and civic infrastructure problems—reviewed phase by phase by mentors.
            </p>
          </div>
          <Button variant="outline" className="rounded-full" render={<Link href="/courses" />}>
            Explore Curriculum <ArrowUpRight className="ml-2 h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: idx * 0.1 }}
              className="group flex flex-col rounded-2xl border bg-card overflow-hidden hover:shadow-lg transition-all duration-300"
            >
              <div className={`h-40 w-full bg-gradient-to-br ${project.color} flex items-center justify-center p-6 relative overflow-hidden`}>
                <div className="absolute inset-0 bg-[url('/noise.svg')] opacity-[0.2] mix-blend-overlay"></div>
                <h3 className="text-xl font-bold text-foreground/85 tracking-tight z-10 text-center">
                  {project.title}
                </h3>
              </div>

              <div className="flex flex-col flex-1 p-6">
                <div className="flex items-center gap-4 mb-4 text-xs font-medium text-muted-foreground">
                  <div className="flex items-center">
                    <Gauge className="mr-1 h-3.5 w-3.5" />
                    {project.difficulty}
                  </div>
                  <div className="flex items-center">
                    <Clock className="mr-1 h-3.5 w-3.5" />
                    {project.duration}
                  </div>
                </div>

                <h4 className="text-xl font-semibold mb-2 line-clamp-1">{project.title}</h4>
                <p className="text-muted-foreground text-sm mb-6 flex-1 line-clamp-2">
                  {project.description}
                </p>

                <div className="flex flex-wrap gap-2 mb-6 mt-auto">
                  {project.tech.map((t) => (
                    <Badge key={t} variant="secondary" className="bg-muted hover:bg-muted font-normal text-xs">
                      {t}
                    </Badge>
                  ))}
                </div>

                <Button
                  variant="outline"
                  className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                  render={<Link href="/register/student" />}
                >
                  Start Capstone
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
