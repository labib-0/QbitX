"use client"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

const faqs = [
  {
    question: "How does QbitX connect university CS courses with industry readiness?",
    answer:
      "During the onboarding diagnostic, you select completed CS subjects such as Data Structures, DBMS, Operating Systems, and Software Engineering. QbitX maps them directly to your target industry blueprint, calculates a baseline Readiness %, and highlights exact skill gaps with 1-click links to courses and capstones.",
  },
  {
    question: "How is the AI Tutor different from copying code from a chatbot?",
    answer:
      "Your workspace AI Tutor sees your active lesson, sandbox code snippet, failing test output, and target role. In Socratic Debug mode it pinpoints the failing assumption and asks a targeted guiding question instead of handing out the answer.",
  },
  {
    question: "How do project milestones, squads, and mentor matching work together?",
    answer:
      "Projects break down into verifiable milestone checklists with GitHub PR links. You can collaborate in 2–5 person engineering squads with sprint Kanban boards and peer reviews, then book office hours with matched mentors whose expertise aligns with your skill gaps.",
  },
  {
    question: "What can I share with recruiters after completing coursework and projects?",
    answer:
      "Mentor-approved capstones automatically populate your public /portfolio/[username] showcase with milestone proof drawers, verified skill badges (Quiz-Verified, Project-Verified, Mentor-Endorsed), cryptographically checkable /verify-certificate links, and a downloadable LaTeX (.tex) resume.",
  },
  {
    question: "Can universities, bootcamps, or partner guilds adopt QbitX?",
    answer:
      "Yes! Our Institution plan includes cohort governance, multi-mentor oversight queues, course authoring studios, PASS early-warning student interventions, and Docker/VPS or Vercel self-hosting options.",
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="py-24 bg-muted/30">
      <div className="container mx-auto px-4 md:px-6 lg:px-8 max-w-4xl">
        <div className="text-center space-y-4 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Frequently Asked Questions</h2>
          <p className="text-muted-foreground text-lg">
            How the diagnostic roadmap, Socratic AI tutor, capstone reviews, and verified credentials work.
          </p>
        </div>

        <Accordion className="w-full space-y-4">
          {faqs.map((faq, idx) => (
            <AccordionItem key={idx} value={`item-${idx}`} className="border rounded-lg px-6 bg-card">
              <AccordionTrigger className="text-left font-semibold hover:no-underline hover:text-primary transition-colors py-6">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground leading-relaxed pb-6">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}
