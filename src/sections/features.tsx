"use client"

import { motion } from "framer-motion"
import { Bot, FolderGit2, GraduationCap, Users, Briefcase, ShieldCheck } from "lucide-react"

const features = [
  {
    title: "CS-to-Industry Skill Bridge",
    description:
      "Connect academic prerequisites like Data Structures, DBMS, and Operating Systems directly to real production skills and role-readiness scores.",
    icon: GraduationCap,
  },
  {
    title: "Context-Aware AI Tutor",
    description:
      "Switch cleanly between Explain, Socratic Debug, Code Review, and Career Coach modes with your active lesson, code snippet, and failing tests attached.",
    icon: Bot,
  },
  {
    title: "Milestone-Driven Capstones",
    description:
      "Build real architectures step-by-step with checklist deliverables, GitHub PR links, and human mentor rubric approvals that automatically verify your skills.",
    icon: FolderGit2,
  },
  {
    title: "Collaborative Engineering Squads",
    description:
      "Form or join 2–5 person capstone squads, manage shared sprint Kanban tasks, link pull requests, and give structured peer code reviews.",
    icon: Users,
  },
  {
    title: "Intelligent Mentor Matching",
    description:
      "Ranks approved faculty and senior engineers by overlap with your target career role, skill gaps, project stack, and upcoming office-hour availability.",
    icon: Briefcase,
  },
  {
    title: "Verified Portfolio & LaTeX CV",
    description:
      "Automatically promote approved projects and endorsed skills to your shareable public portfolio, verifiable certificate registry, and `.tex` resume export.",
    icon: ShieldCheck,
  },
]

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
}

export function FeaturesSection() {
  return (
    <section id="features" className="py-24 bg-muted/30">
      <div className="container mx-auto px-4 md:px-6 lg:px-8">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-primary">
            Everything Connected in One Ecosystem
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Built so every quiz, coding lab, squad sprint, and mentor review directly compounds your career readiness.
          </p>
        </div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {features.map((feature, idx) => (
            <motion.div
              key={idx}
              variants={itemVariants}
              whileHover={{ y: -5 }}
              className="group relative p-8 rounded-lg border bg-card shadow-sm hover:shadow-lg transition-all duration-300"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity rounded-lg pointer-events-none" />
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300">
                <feature.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="text-xl font-semibold mb-2">{feature.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
