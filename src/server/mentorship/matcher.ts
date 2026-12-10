import { db, schema } from "@/server/db";
import { and, asc, eq, gte, inArray } from "drizzle-orm";

export interface RankedMentorRecommendation {
  mentorProfileId: string;
  userId: string;
  name: string;
  image: string | null;
  headline: string;
  companyOrUniversity: string | null;
  expertise: string[];
  yearsOfExperience: number;
  rating: string | null;
  matchScore: number;
  matchReasons: string[];
  openOfficeHoursCount: number;
  nextAvailableSlot: {
    id: string;
    title: string;
    startTime: string;
  } | null;
}

function tokenize(items: Array<string | null | undefined>): string[] {
  return items
    .filter((x): x is string => Boolean(x))
    .flatMap((text) =>
      text
        .toLowerCase()
        .split(/[\s,&/()+-]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    );
}

export async function getRecommendedMentorsForUser(userId: string): Promise<{
  targetRoleTitle: string;
  skillGapFocus: string[];
  recommendations: RankedMentorRecommendation[];
}> {
  const now = new Date();

  const [profiles, userSkills, blueprints, projectEnrolls, approvedMentors, upcomingSessions] =
    await Promise.all([
      db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, userId)).limit(1),
      db.select().from(schema.skillAssessments).where(eq(schema.skillAssessments.userId, userId)),
      db.select().from(schema.careerRoleBlueprints).where(eq(schema.careerRoleBlueprints.isActive, true)),
      db
        .select({
          title: schema.projects.title,
          technologies: schema.projects.technologies,
        })
        .from(schema.projectEnrollments)
        .innerJoin(schema.projects, eq(schema.projectEnrollments.projectId, schema.projects.id))
        .where(eq(schema.projectEnrollments.userId, userId)),
      db
        .select({
          profile: schema.mentorProfiles,
          userName: schema.users.name,
          userImage: schema.users.image,
        })
        .from(schema.mentorProfiles)
        .innerJoin(schema.users, eq(schema.mentorProfiles.userId, schema.users.id))
        .where(eq(schema.mentorProfiles.isApproved, true)),
      db
        .select()
        .from(schema.officeHourSessions)
        .where(
          and(
            inArray(schema.officeHourSessions.status, ["scheduled", "available"]),
            gte(schema.officeHourSessions.startTime, new Date(now.getTime() - 2 * 60 * 60 * 1000))
          )
        )
        .orderBy(asc(schema.officeHourSessions.startTime)),
    ]);

  const profile = profiles[0] || null;
  const activeBlueprint =
    blueprints.find((b) => b.slug === profile?.targetRoleSlug) ||
    blueprints.find((b) => profile?.track && b.title.toLowerCase().includes(profile.track.toLowerCase())) ||
    blueprints[0] ||
    null;

  const targetRoleTitle =
    activeBlueprint?.title || profile?.track || "Full-Stack Software Engineer";

  // Identify student's skill gap priority names & tokens
  const belowTargetSkills = userSkills
    .filter((s) => s.score < (s.targetScore || 90))
    .sort((a, b) => (b.targetScore - b.score) - (a.targetScore - a.score));

  const blueprintSkillNames = (activeBlueprint?.requiredSkills || []).map((r) => r.name);
  const gapSkillNames =
    belowTargetSkills.length > 0
      ? belowTargetSkills.map((s) => s.skillName)
      : blueprintSkillNames.length > 0
      ? blueprintSkillNames
      : ["TypeScript", "PostgreSQL", "Algorithms"];

  const gapTokens = tokenize(gapSkillNames);
  const roleTokens = tokenize([targetRoleTitle, profile?.track, ...(profile?.selectedSkills || [])]);
  const projectTechList = projectEnrolls.flatMap((p) => p.technologies || []);
  const projectTokens = tokenize(projectTechList);

  const ranked = approvedMentors.map((row) => {
    const m = row.profile;
    const mentorExpertise = Array.isArray(m.expertise) ? m.expertise : [];
    const mentorTextBlob = `${m.headline || ""} ${m.bio || ""} ${mentorExpertise.join(" ")}`.toLowerCase();
    const mentorTokenSet = new Set(tokenize([m.headline, m.bio, ...mentorExpertise]));

    // 1. Skill-Gap & Role Alignment (up to 45 pts)
    const matchedGaps: string[] = [];
    for (const gapName of gapSkillNames) {
      const subTokens = tokenize([gapName]);
      if (
        mentorTextBlob.includes(gapName.toLowerCase()) ||
        subTokens.some((tok) => mentorTokenSet.has(tok))
      ) {
        matchedGaps.push(gapName);
      }
    }
    const roleMatches = roleTokens.filter((tok) => mentorTokenSet.has(tok)).length;
    const skillGapScore = Math.min(45, matchedGaps.length * 14 + Math.min(17, roleMatches * 4));

    // 2. Active Project Tech Overlap (up to 25 pts)
    const matchedProjectTech = projectTechList.filter((tech) =>
      mentorTextBlob.includes(tech.toLowerCase()) ||
      tokenize([tech]).some((tok) => mentorTokenSet.has(tok))
    );
    const projectScore =
      projectTokens.length === 0
        ? 10
        : Math.min(25, matchedProjectTech.length * 9);

    // 3. Experience & Track Weight (up to 15 pts)
    const years = m.yearsOfExperience || 3;
    const expScore = Math.min(15, Math.max(6, years * 2));

    // 4. Upcoming Office-Hour Availability (up to 15 pts)
    const mentorSlots = upcomingSessions.filter((s) => s.mentorId === m.userId);
    const availabilityScore = mentorSlots.length > 0 ? Math.min(15, 7 + mentorSlots.length * 4) : 4;

    const rawScore = skillGapScore + projectScore + expScore + availabilityScore;
    const matchScore = Math.min(99, Math.max(48, rawScore));

    // Construct transparent matchReasons
    const matchReasons: string[] = [];
    if (matchedGaps.length > 0) {
      matchReasons.push(`Covers skill gap: ${matchedGaps.slice(0, 2).join(", ")}`);
    } else if (roleMatches > 0 || gapTokens.some((t) => mentorTokenSet.has(t))) {
      matchReasons.push(`Aligns with your ${targetRoleTitle} roadmap`);
    }
    if (matchedProjectTech.length > 0) {
      matchReasons.push(`Matches active capstone stack (${matchedProjectTech.slice(0, 2).join(", ")})`);
    }
    if (mentorSlots.length > 0) {
      matchReasons.push(`${mentorSlots.length} upcoming office-hour slot(s) open`);
    }
    if (matchReasons.length === 0) {
      matchReasons.push(`Verified ${years}+ yrs mentor • ${mentorExpertise.slice(0, 2).join(", ") || "CS & Software Engineering"}`);
    }

    const nextSlot = mentorSlots[0] || null;

    return {
      mentorProfileId: m.id,
      userId: m.userId,
      name: row.userName || m.fullName,
      image: row.userImage || null,
      headline: m.headline || "Senior Engineering Mentor",
      companyOrUniversity: m.company || null,
      expertise: mentorExpertise,
      yearsOfExperience: years,
      rating: m.rating || "4.9",
      matchScore,
      matchReasons,
      openOfficeHoursCount: mentorSlots.length,
      nextAvailableSlot: nextSlot
        ? {
            id: nextSlot.id,
            title: nextSlot.title,
            startTime: nextSlot.startTime.toISOString(),
          }
        : null,
    };
  });

  ranked.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b.openOfficeHoursCount !== a.openOfficeHoursCount) {
      return b.openOfficeHoursCount - a.openOfficeHoursCount;
    }
    return Number(b.rating || 0) - Number(a.rating || 0);
  });

  return {
    targetRoleTitle,
    skillGapFocus: gapSkillNames.slice(0, 3),
    recommendations: ranked,
  };
}
