"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { motion } from "framer-motion"
import { ArrowRight, Bot, Code2, LineChart, Terminal, Compass, Code, Database, Globe, Cpu } from "lucide-react"

const PARTICLES = [
  { Icon: Code, initialX: -120, targetX: 80, duration: 20, size: 48, left: "15%" },
  { Icon: Database, initialX: 60, targetX: -60, duration: 18, size: 54, left: "30%" },
  { Icon: Globe, initialX: -50, targetX: 110, duration: 22, size: 42, left: "45%" },
  { Icon: Cpu, initialX: 140, targetX: -90, duration: 16, size: 50, left: "60%" },
  { Icon: Code2, initialX: -80, targetX: 70, duration: 24, size: 46, left: "75%" },
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden pt-24 pb-32 md:pt-32 md:pb-40 bg-background">
      {/* Animated Ambient Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.3, 0.5, 0.3],
            rotate: [0, 90, 0],
          }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-[20%] -right-[10%] w-[600px] h-[600px] rounded-full bg-cyan-400/20 blur-[120px]"
        />
        <motion.div
          animate={{
            scale: [1, 1.5, 1],
            opacity: [0.2, 0.4, 0.2],
            x: [0, 100, 0],
            y: [0, -50, 0],
          }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut", delay: 2 }}
          className="absolute top-[30%] -left-[15%] w-[500px] h-[500px] rounded-full bg-primary/20 blur-[100px]"
        />

        {PARTICLES.map(({ Icon, initialX, targetX, duration, size, left }, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: "100vh", x: initialX }}
            animate={{
              opacity: [0, 0.5, 0],
              y: ["100vh", "-20vh"],
              x: targetX,
              rotate: [0, 360],
            }}
            transition={{
              duration,
              repeat: Infinity,
              ease: "linear",
              delay: i * 2.5,
            }}
            className="absolute text-primary/30"
            style={{ left }}
          >
            <Icon size={size} strokeWidth={1.5} />
          </motion.div>
        ))}
      </div>

      <div className="container mx-auto px-4 md:px-6 relative z-10">
        <div className="flex flex-col lg:flex-row items-center gap-12">
          {/* Headlines (Left Aligned) */}
          <div className="flex-1 space-y-8 text-left">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-6 max-w-2xl"
            >
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-primary leading-tight">
                Bridge University CS<br />
                <span className="text-cyan-500">
                  To Engineering Careers.
                </span>
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground leading-relaxed max-w-xl">
                QbitX pairs Socratic AI tutoring, university CS-to-industry roadmaps, milestone capstones, squad code reviews, and matched mentors to turn coursework into verifiable engineering proof.
              </p>
            </motion.div>

            {/* Open Diagnostic Pill */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-6 mb-8 inline-flex flex-col sm:flex-row items-center gap-4 bg-muted/50 p-4 rounded-lg border border-border shadow-sm w-fit"
            >
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 p-2 rounded text-primary">
                  <Compass className="h-5 w-5" />
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-foreground">Continuous Career Engine</p>
                  <p className="text-muted-foreground">Self-paced tracks + matched mentor clinics</p>
                </div>
              </div>
              <div className="hidden sm:block w-px h-10 bg-border"></div>
              <Link href="/mentors" className="text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Browse Approved Mentors →
              </Link>
            </motion.div>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto flex-wrap"
            >
              <Button size="lg" className="h-12 px-8 text-base rounded shadow-md hover:shadow-lg transition-all bg-sky-500 hover:bg-sky-600 text-white" render={<Link href="/register/student" />}>
                Start Career Diagnostic
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-8 text-base rounded" render={<Link href="/courses" />}>
                Explore Courses
              </Button>
              <Button size="lg" variant="ghost" className="h-12 px-6 text-base rounded" render={<Link href="/docs" />}>
                Live Docs
              </Button>
            </motion.div>
          </div>

          {/* Interactive Journey Preview UI */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.4 }}
            className="flex-1 w-full relative mt-8 lg:mt-0"
          >
            <div className="relative rounded-lg border bg-card/80 backdrop-blur-xl shadow-xl overflow-hidden border-t-4 border-t-cyan-500">
              <div className="h-10 border-b flex items-center justify-between px-4 bg-muted/30">
                <div className="flex space-x-2">
                  <div className="h-3 w-3 rounded-full bg-red-500/80"></div>
                  <div className="h-3 w-3 rounded-full bg-yellow-500/80"></div>
                  <div className="h-3 w-3 rounded-full bg-green-500/80"></div>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">workspace://socratic-debug</span>
              </div>

              <div className="p-4 md:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                <div className="col-span-1 md:col-span-2 space-y-4">
                  <div className="rounded-lg border bg-background p-4 shadow-sm h-full space-y-4">
                    <div className="flex items-center justify-between border-b pb-2">
                      <div className="flex items-center gap-2">
                        <Bot className="h-5 w-5 text-primary" />
                        <span className="font-semibold text-sm">Context-Aware AI Tutor</span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        Socratic Debug
                      </span>
                    </div>
                    <div className="space-y-3">
                      <div className="flex gap-3">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-muted flex items-center justify-center">
                          <span className="text-xs font-medium">You</span>
                        </div>
                        <div className="bg-muted p-3 rounded-xl rounded-tl-none text-sm w-[85%]">
                          My binary search fails on an empty input list (`Expected -1, got undefined`).
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-primary/20 flex items-center justify-center text-primary">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="bg-primary/5 p-3 rounded-xl rounded-tl-none text-sm w-[85%] border border-primary/10">
                          Trace line 4 before editing: if <code>low &gt; high</code> immediately on an empty array, what value does your function return? Add the missing base-case return.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-lg border bg-background p-4 shadow-sm flex flex-col items-center justify-center space-y-2 py-6">
                    <LineChart className="h-8 w-8 text-cyan-500" />
                    <span className="font-semibold text-sm">Role Readiness</span>
                    <span className="text-xs text-muted-foreground">Backend Systems: 84%</span>
                    <div className="w-full bg-muted rounded-full h-2 mt-2">
                      <div className="bg-cyan-500 h-2 rounded-full" style={{ width: "84%" }}></div>
                    </div>
                  </div>
                  <div className="rounded-lg border bg-background p-4 shadow-sm flex flex-col items-center justify-center space-y-2 py-6 text-center">
                    <Terminal className="h-8 w-8 text-primary" />
                    <span className="font-semibold text-sm">Capstone PR Loop</span>
                    <span className="text-xs text-muted-foreground">bKash Ledger • 2 Verified Milestones</span>
                    <Button size="sm" className="w-full mt-2 h-8 text-xs" render={<Link href="/courses" />}>
                      Preview Courses
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
