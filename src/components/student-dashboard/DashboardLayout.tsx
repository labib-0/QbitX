"use client";

import React, { useState, useEffect } from "react";
import { TopNavbar } from "./TopNavbar";
import { LeftSidebar } from "./LeftSidebar";
import { RunningCourseCard } from "./RunningCourseCard";
import { AllCoursesGrid } from "./AllCoursesGrid";
import { RightSidebar } from "./RightSidebar";
import { StudentDashboardProvider } from "./StudentDashboardContext";

import { LearningFamilyWidget } from "./LearningFamilyWidget";
import { GuildsWidget } from "./GuildsWidget";
import { AIAssistantWidget } from "./AIAssistantWidget";
import { AssignmentsWidget } from "./AssignmentsWidget";
import { CertificatesWidget } from "./CertificatesWidget";
import { ProfileWidget } from "./ProfileWidget";
import { SettingsWidget } from "./SettingsWidget";
import { HelpDeskModal } from "./HelpDeskModal";
import { AchievementsWidget } from "./AchievementsWidget";
import { ProjectsWidget } from "./ProjectsWidget";
import { CareerCenterWidget } from "./CareerCenterWidget";
import { JourneyHeroCard } from "./JourneyHeroCard";
import { RecommendedMentorsCard } from "./RecommendedMentorsCard";
import { AcademicEngine } from "./AcademicEngine";
import { SkillEngine } from "./SkillEngine";
import { TeamWorkspaceWidget } from "./TeamWorkspaceWidget";

import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import { RefreshCw, ArrowRight, Briefcase } from "lucide-react";

function StudentDashboardShell() {
  const { user, isLoading: authLoading } = useAuth();
  const isAuthenticated = !!user;
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("Dashboard");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showAIDrawer, setShowAIDrawer] = useState(false);
  const [aiStarterPrompt, setAiStarterPrompt] = useState<string | undefined>(undefined);
  const [showHelpDeskModal, setShowHelpDeskModal] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window !== "undefined") {
        const tabParam = new URLSearchParams(window.location.search).get("tab");
        if (tabParam) {
          setActiveTab(tabParam);
        }
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push("/login/student");
    }
  }, [isAuthenticated, authLoading, router]);

  const openAIAssistant = (starterPrompt?: string) => {
    setAiStarterPrompt(starterPrompt);
    setShowAIDrawer(true);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen student-canvas flex flex-col items-center justify-center space-y-3">
        <RefreshCw className="h-6 w-6 animate-spin text-sky-600" />
        <p className="text-xs font-medium text-slate-500">
          Loading QbitX Student Workspace...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen student-canvas text-foreground flex font-sans antialiased">
      {/* Persistent Full-Height Left Sidebar */}
      <LeftSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((v) => !v)}
        onOpenAIAssistant={() => openAIAssistant()}
        onOpenHelpDesk={() => setShowHelpDeskModal(true)}
      />

      {/* Right App Frame: Sticky Header + Main Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopNavbar
          activeTab={activeTab}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((v) => !v)}
          onOpenAIAssistant={() => openAIAssistant()}
          onSelectTab={(tab) => setActiveTab(tab)}
        />

        <main className="flex-1 min-w-0">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {activeTab === "Dashboard" && (
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
                {/* Main Workspace Column */}
                <div className="min-w-0 space-y-6">
                  {/* Unified Command Center: Module A + Module B */}
                  <div className="space-y-5">
                    <JourneyHeroCard onSelectTab={(tab) => setActiveTab(tab)} />
                    <RunningCourseCard />
                  </div>

                  {/* Adaptive Zero-Orphan Course Grid */}
                  <AllCoursesGrid />

                  {/* Compact 2-Column Verified Skill Engine */}
                  <SkillEngine />

                  {/* Balanced 2x2 Academic-to-Industry Bridge */}
                  <AcademicEngine />

                  {/* Editorial Recommended Mentors */}
                  <RecommendedMentorsCard />

                  {/* Quiet Single-Line Portfolio & Capstone Footer Banner */}
                  <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                        <Briefcase className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-snug">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Ready to turn verified skills into your portfolio?
                        </span>{" "}
                        Ship capstone milestones and export your ATS-ready CV.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab("Career Center")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-medium shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                    >
                      <span>Open Career & Resume</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Consolidated 340px Right Context Rail */}
                <RightSidebar onOpenAIAssistant={openAIAssistant} />
              </div>
            )}

            {activeTab === "My Learning" && (
              <div className="space-y-6">
                <RunningCourseCard />
                <AllCoursesGrid />
              </div>
            )}

            {activeTab === "Learning Families" && (
              <div className="space-y-6">
                <TeamWorkspaceWidget />
                <LearningFamilyWidget />
                <GuildsWidget />
              </div>
            )}
            {activeTab === "Projects" && <ProjectsWidget />}
            {activeTab === "Assignments" && <AssignmentsWidget />}
            {activeTab === "Career Center" && <CareerCenterWidget />}
            {activeTab === "Certificates" && <CertificatesWidget />}
            {activeTab === "Settings" && <SettingsWidget />}
            {activeTab === "Profile" && <ProfileWidget />}
            {activeTab === "Achievements" && <AchievementsWidget />}
          </div>
        </main>
      </div>

      {/* On-Demand AI Mentor Drawer (no floating pill obscuring content) */}
      {showAIDrawer && (
        <AIAssistantWidget
          key={aiStarterPrompt || "default"}
          isFloating
          initialPrompt={aiStarterPrompt}
          onCloseFloating={() => {
            setShowAIDrawer(false);
            setAiStarterPrompt(undefined);
          }}
        />
      )}

      {/* Help Desk Modal */}
      <HelpDeskModal
        isOpen={showHelpDeskModal}
        onClose={() => setShowHelpDeskModal(false)}
      />
    </div>
  );
}

export function StudentDashboardLayout() {
  return (
    <StudentDashboardProvider>
      <StudentDashboardShell />
    </StudentDashboardProvider>
  );
}
