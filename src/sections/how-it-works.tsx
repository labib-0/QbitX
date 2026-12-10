"use client"

import { motion } from "framer-motion"
import { Compass, Bot, FolderGit2, ShieldCheck } from "lucide-react"

const steps = [
  {
    id: 1,
    title: "Career Diagnostic & Personalized Roadmap",
    icon: Compass,
    description:
      "Map your completed university CS coursework (DSA, DBMS, OS) and complete a 2-minute baseline diagnostic to surface missing industry skills.",
    gradient: "from-blue-600/10 to-cyan-400/10 hover:from-blue-600 hover:to-cyan-400",
    iconColor: "text-blue-500",
    textHover: "group-hover:text-white",
  },
  {
    id: 2,
    title: "Concept Mastery with Socratic AI",
    icon: Bot,
    description:
      "Practice inside the browser coding sandbox with four AI Tutor modes—Explain, Socratic Debug, Code Review, and Career Coach—that guide thinking rather than spoon-feeding answers.",
    gradient: "from-purple-600/10 to-pink-500/10 hover:from-purple-600 hover:to-pink-500",
    iconColor: "text-purple-500",
    textHover: "group-hover:text-white",
  },
  {
    id: 3,
    title: "Milestone Projects & Collaborative Squads",
    icon: FolderGit2,
    description:
      "Ship production software capstones phase-by-phase with GitHub PR deliverables, shared squad Kanban sprint boards, and peer code reviews.",
    gradient: "from-emerald-500/10 to-teal-400/10 hover:from-emerald-500 hover:to-teal-400",
    iconColor: "text-emerald-500",
    textHover: "group-hover:text-white",
  },
  {
    id: 4,
    title: "Mentor Matching & Verified Portfolio",
    icon: ShieldCheck,
    description:
      "Connect with matched engineering mentors covering your skill gaps, receive rubric sign-offs, and share recruiter-ready portfolios and LaTeX CVs.",
    gradient: "from-indigo-500/10 to-sky-500/10 hover:from-indigo-500 hover:to-sky-500",
    iconColor: "text-indigo-500",
    textHover: "group-hover:text-white",
  },
]

export function HowItWorksSection() {
  return (
    <section className="py-24 bg-muted/30 border-y border-border/50">
      <div className="container mx-auto px-4 md:px-6 lg:px-8">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">
            How the Continuous Journey Works
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A connected four-stage apprenticeship loop turning computer science fundamentals into verifiable industry readiness.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {steps.map((step, index) => (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              whileHover={{ scale: 1.02 }}
              className={`rounded-2xl border border-border p-8 shadow-sm transition-all duration-500 relative group overflow-hidden bg-gradient-to-br ${step.gradient}`}
            >
              <div className="relative z-10 space-y-4">
                <div className="h-14 w-14 rounded-xl bg-background/60 backdrop-blur-md flex items-center justify-center shadow-lg mb-4 group-hover:bg-white/20 transition-colors duration-500">
                  <step.icon className={`h-7 w-7 ${step.iconColor} ${step.textHover} transition-colors duration-500`} />
                </div>

                <h3 className={`text-xl font-bold text-foreground flex items-center gap-3 transition-colors duration-500 ${step.textHover}`}>
                  <span className={`text-sm font-black px-2 py-1 rounded bg-background/60 backdrop-blur-md ${step.iconColor} ${step.textHover}`}>
                    0{step.id}
                  </span>
                  <span>{step.title}</span>
                </h3>
                <p className="text-muted-foreground leading-relaxed text-sm sm:text-base transition-colors duration-500 group-hover:text-white/90">
                  {step.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
