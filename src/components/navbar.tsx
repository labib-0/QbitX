"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { motion } from "framer-motion"
import { Menu, Sparkles, X } from "lucide-react"
import { useAuth } from "@/context/authContext"

const navLinks = [
  { name: "Home", href: "/" },
  { name: "Courses", href: "/courses" },
  { name: "Mentors", href: "/mentors" },
  { name: "Docs & Deck", href: "/docs" },
  { name: "Features", href: "/#features" },
  { name: "Roadmaps", href: "/#roadmaps" },
  { name: "Pricing", href: "/#pricing" },
  { name: "AI Mentor", href: "/#mentor" },
]

export function Navbar() {
  const [isOpen, setIsOpen] = React.useState(false)
  const { user } = useAuth()

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex gap-2 items-center">
          <Link href="/" className="flex items-center space-x-2">
            <Image 
              src="/logo_transparent_low_res.png" 
              alt="QbitX Logo" 
              width={140} 
              height={45} 
              className="object-contain"
              priority
            />
          </Link>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="text-muted-foreground transition-colors hover:text-primary"
            >
              {link.name}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {user && (
            <Link
              href="/ai-mentor"
              aria-label="Open Full AI Mentor Workspace"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white ring-1 ring-sky-500/30 shadow-xs text-xs font-semibold transition-all whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>AI Mentor</span>
            </Link>
          )}
          <ThemeToggle />
          <Button className="rounded-full font-semibold bg-sky-500 hover:bg-sky-600 text-white" render={<Link href="/register/student" />}>
            Get Started
          </Button>
        </div>

        {/* Mobile Menu Button */}
        <div className="md:hidden flex items-center gap-4">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Toggle Menu"
          >
            {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
        </div>
      </div>

      {/* Mobile Nav */}
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="md:hidden border-b bg-background"
        >
          <nav className="flex flex-col p-4 space-y-4">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className="text-sm font-medium text-muted-foreground hover:text-primary"
                onClick={() => setIsOpen(false)}
              >
                {link.name}
              </Link>
            ))}
            <div className="flex flex-col gap-2 pt-4 border-t">
              {user && (
                <Link
                  href="/ai-mentor"
                  aria-label="Open Full AI Mentor Workspace"
                  onClick={() => setIsOpen(false)}
                  className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Mentor</span>
                </Link>
              )}
              <Button className="w-full justify-center rounded-full font-semibold bg-sky-500 hover:bg-sky-600 text-white" render={<Link href="/register/student" />}>
                Get Started
              </Button>
            </div>
          </nav>
        </motion.div>
      )}
    </motion.header>
  )
}
