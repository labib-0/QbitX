import { db, schema } from "../../server/db";
import { ensureDbSchema } from "../../server/db/init";
import { auth } from "../../server/auth";
import { eq } from "drizzle-orm";

export async function runSeed() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRODUCTION_SEED !== "true") {
    throw new Error(
      "[QbitX Security] Refusing to run demo seed script in production. Demo seeds inject known credentials. To seed production curriculum, set ALLOW_PRODUCTION_SEED=true with customized INITIAL_ADMIN_PASSWORD."
    );
  }

  console.log("🌱 Starting QbitX database seed...");
  await ensureDbSchema();

  // 1. Seed Tracks
  const trackWebAI = {
    id: "trk-web-ai",
    slug: "web-ai-engineering",
    title: "Full-Stack Web & AI Engineering",
    description: "Master modern full-stack web development with Next.js, TypeScript, and Generative AI integrations.",
    icon: "Cpu",
    orderIndex: 1,
    isPublished: true,
  };

  const trackCS = {
    id: "trk-cs-fundamentals",
    slug: "cs-fundamentals",
    title: "Computer Science & Systems",
    description: "Core algorithms, data structures, operating systems, and distributed architecture.",
    icon: "Binary",
    orderIndex: 2,
    isPublished: true,
  };

  const trackCloudSys = {
    id: "trk-cloud-sys",
    slug: "cloud-systems",
    title: "Cloud & Distributed Systems Architecture",
    description: "Microservices, event streams, Docker, Kubernetes, and high-concurrency databases.",
    icon: "Server",
    orderIndex: 3,
    isPublished: true,
  };

  for (const trk of [trackWebAI, trackCS, trackCloudSys]) {
    const existing = await db.select().from(schema.tracks).where(eq(schema.tracks.id, trk.id));
    if (existing.length === 0) {
      await db.insert(schema.tracks).values(trk);
    }
  }

  // 2. Seed Admin User & Mentor Users with Credential Auth
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL || "admin@qbitx.com";
  const existingAdmin = await db.select().from(schema.users).where(eq(schema.users.email, adminEmail));
  let adminId = "usr-admin-initial";
  if (existingAdmin.length === 0) {
    try {
      const res = await auth.api.signUpEmail({
        body: {
          email: adminEmail,
          password: process.env.INITIAL_ADMIN_PASSWORD || "AdminPassword123!",
          name: process.env.INITIAL_ADMIN_NAME || "System Super Admin",
        },
      });
      adminId = res.user.id;
      await db
        .update(schema.users)
        .set({ role: "super_admin", emailVerified: true })
        .where(eq(schema.users.id, adminId));
    } catch {
      await db.insert(schema.users).values({
        id: adminId,
        name: process.env.INITIAL_ADMIN_NAME || "System Super Admin",
        email: adminEmail,
        emailVerified: true,
        role: "super_admin",
        status: "active",
        image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200",
      });
    }
  } else {
    adminId = existingAdmin[0].id;
  }

  // Seed Mentor Dr. Tariqul Islam with Credential Auth
  const mentorEmail = "mentor@qbitx.com";
  const existingMentor = await db.select().from(schema.users).where(eq(schema.users.email, mentorEmail));
  let mentor1Id = "usr-mentor-tariqul";
  if (existingMentor.length === 0) {
    try {
      const res = await auth.api.signUpEmail({
        body: {
          email: mentorEmail,
          password: "MentorPassword123!",
          name: "Dr. Tariqul Islam",
        },
      });
      mentor1Id = res.user.id;
      await db
        .update(schema.users)
        .set({ role: "mentor", emailVerified: true })
        .where(eq(schema.users.id, mentor1Id));
    } catch {
      await db.insert(schema.users).values({
        id: mentor1Id,
        name: "Dr. Tariqul Islam",
        email: mentorEmail,
        emailVerified: true,
        role: "mentor",
        status: "active",
        image: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200",
      });
    }
  } else {
    mentor1Id = existingMentor[0].id;
    await db.update(schema.users).set({ name: "Dr. Tariqul Islam" }).where(eq(schema.users.id, mentor1Id));
  }

  // Seed Test Student Jeifer Gomes with Credential Auth
  const studentEmail = "student@qbitx.com";
  const existingStudent = await db.select().from(schema.users).where(eq(schema.users.email, studentEmail));
  let student1Id = "usr-student-jeifer";
  if (existingStudent.length === 0) {
    try {
      const res = await auth.api.signUpEmail({
        body: {
          email: studentEmail,
          password: "StudentPassword123!",
          name: "Jeifer Gomes",
        },
      });
      student1Id = res.user.id;
      await db
        .update(schema.users)
        .set({ role: "student", emailVerified: true })
        .where(eq(schema.users.id, student1Id));
    } catch {
      await db.insert(schema.users).values({
        id: student1Id,
        name: "Jeifer Gomes",
        email: studentEmail,
        emailVerified: true,
        role: "student",
        status: "active",
      });
    }
  } else {
    student1Id = existingStudent[0].id;
    await db.update(schema.users).set({ name: "Jeifer Gomes" }).where(eq(schema.users.id, student1Id));
  }

  // Seed Dedicated Jeifer Gomes Account (jeifer.gomes@qbitx.com)
  const jeiferEmail = "jeifer.gomes@qbitx.com";
  let jeiferId = "usr-student-jeifer-direct";
  const existingJeifer = await db.select().from(schema.users).where(eq(schema.users.email, jeiferEmail));
  if (existingJeifer.length === 0) {
    try {
      const res = await auth.api.signUpEmail({
        body: {
          email: jeiferEmail,
          password: "StudentPassword123!",
          name: "Jeifer Gomes",
        },
      });
      jeiferId = res.user.id;
      await db
        .update(schema.users)
        .set({ role: "student", emailVerified: true })
        .where(eq(schema.users.id, jeiferId));
    } catch {
      await db.insert(schema.users).values({
        id: jeiferId,
        name: "Jeifer Gomes",
        email: jeiferEmail,
        emailVerified: true,
        role: "student",
        status: "active",
      });
    }
  } else {
    jeiferId = existingJeifer[0].id;
  }

  // Seed Mentor Eng. Mahbubur Rahman
  const mentor2 = {
    id: "usr-mentor-mahbubur",
    name: "Eng. Mahbubur Rahman",
    email: "mahbubur.rahman@qbitx.com",
    emailVerified: true,
    role: "mentor" as const,
    status: "active" as const,
    image: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200",
  };
  const exists2 = await db.select().from(schema.users).where(eq(schema.users.email, mentor2.email));
  if (exists2.length === 0) {
    await db.insert(schema.users).values(mentor2);
  } else {
    await db.update(schema.users).set({ name: mentor2.name }).where(eq(schema.users.id, exists2[0].id));
    mentor2.id = exists2[0].id;
  }

  // Seed Mentor Nusrat Jahan
  const mentor3 = {
    id: "usr-mentor-nusrat",
    name: "Nusrat Jahan",
    email: "nusrat.jahan@qbitx.com",
    emailVerified: true,
    role: "mentor" as const,
    status: "active" as const,
    image: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200",
  };
  const exists3 = await db.select().from(schema.users).where(eq(schema.users.email, mentor3.email));
  if (exists3.length === 0) {
    await db.insert(schema.users).values(mentor3);
  } else {
    mentor3.id = exists3[0].id;
  }

  // Seed additional Bangladeshi Students
  const additionalStudents = [
    {
      id: "usr-student-anika",
      name: "Anika Tabassum",
      email: "anika.tabassum@qbitx.com",
      emailVerified: true,
      role: "student" as const,
      status: "active" as const,
      image: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200",
    },
    {
      id: "usr-student-nafis",
      name: "Nafis Fuad",
      email: "nafis.fuad@qbitx.com",
      emailVerified: true,
      role: "student" as const,
      status: "active" as const,
      image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200",
    },
    {
      id: "usr-student-sumaiya",
      name: "Sumaiya Rahman",
      email: "sumaiya.rahman@qbitx.com",
      emailVerified: true,
      role: "student" as const,
      status: "active" as const,
      image: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200",
    },
  ];

  for (const s of additionalStudents) {
    const ex = await db.select().from(schema.users).where(eq(schema.users.email, s.email));
    if (ex.length === 0) {
      await db.insert(schema.users).values(s);
    }
  }

  // Mentor profiles
  const mProf1 = {
    id: "mprof-tariqul",
    userId: mentor1Id,
    fullName: "Dr. Tariqul Islam",
    expertise: ["Next.js", "TypeScript", "LLM Systems", "React 19"],
    skills: ["Full-Stack Architecture", "Next.js App Router", "Prompt Engineering", "Vector Databases"],
    technologies: ["Next.js", "TypeScript", "Tailwind CSS", "Neon PostgreSQL", "Google Gemini"],
    yearsOfExperience: 10,
    bio: "Associate Professor of Computer Science & Engineering at BUET, Lead AI Architect at QbitX, guiding university engineers in full-stack AI system architectures.",
    companyOrUniversity: "BUET / QbitX Faculty",
    isApproved: true,
    availabilityStatus: "available",
    meetingLink: "https://meet.google.com/qbitx-office-hours-tariqul",
  };

  const mProf2 = {
    id: "mprof-mahbubur",
    userId: mentor2.id,
    fullName: "Eng. Mahbubur Rahman",
    expertise: ["Algorithms", "Data Structures", "System Design", "Distributed Systems"],
    skills: ["Algorithm Optimization", "Dynamic Programming", "Graph Theory", "Distributed Systems"],
    technologies: ["Python", "C++", "Docker", "PostgreSQL"],
    yearsOfExperience: 8,
    bio: "Senior Staff Software Engineer & Systems Architect (ex-Brain Station 23 / Chaldal), competitive programming mentor and coach to over 600 CS undergraduates.",
    companyOrUniversity: "Brain Station 23 / BUET CSE Alum",
    isApproved: true,
    availabilityStatus: "available",
    meetingLink: "https://meet.google.com/qbitx-office-hours-mahbubur",
  };

  const mProf3 = {
    id: "mprof-nusrat",
    userId: mentor3.id,
    fullName: "Nusrat Jahan",
    expertise: ["Frontend Architecture", "UI/UX Engineering", "Web Performance", "React 19"],
    skills: ["Design Systems", "Tailwind CSS v4", "State Management", "Micro-frontends"],
    technologies: ["TypeScript", "Next.js", "Tailwind CSS", "PostgreSQL"],
    yearsOfExperience: 7,
    bio: "Senior Frontend Architect & UI/UX Specialist (ex-Pathao, BRAC University Alum), passionate about high-performance web applications and accessibility.",
    companyOrUniversity: "BRAC University / QbitX Faculty",
    isApproved: true,
    availabilityStatus: "available",
    meetingLink: "https://meet.google.com/qbitx-office-hours-nusrat",
  };

  for (const mp of [mProf1, mProf2, mProf3]) {
    const exists = await db.select().from(schema.mentorProfiles).where(eq(schema.mentorProfiles.userId, mp.userId));
    if (exists.length === 0) {
      await db.insert(schema.mentorProfiles).values(mp);
    } else {
      await db.update(schema.mentorProfiles).set(mp).where(eq(schema.mentorProfiles.userId, mp.userId));
    }
  }

  // Student Profiles
  const sProfJeifer = {
    id: "sprof-jeifer",
    userId: student1Id,
    university: "Notre Dame University Bangladesh (NDUB)",
    department: "Computer Science & Engineering",
    academicYear: "3rd Year",
    bio: "3rd-year CSE undergraduate at Notre Dame University Bangladesh (NDUB). Specializing in Full-Stack Web & AI Engineering, cloud microservices, and distributed systems.",
    track: "Full-Stack Web & AI Engineering",
    learningGoals: ["Master Next.js 16 App Router", "Architect Microservices", "Build Production AI Systems"],
    selectedSkills: ["TypeScript", "Next.js", "Python", "PostgreSQL", "Google Gemini", "Docker"],
    careerInterests: ["Full-Stack Engineer", "AI Application Developer", "Cloud Architect"],
    skills: ["TypeScript", "Next.js", "Python", "PostgreSQL", "Google Gemini", "Docker", "Tailwind CSS"],
    githubUrl: "https://github.com/jeifer-gomes",
    linkedinUrl: "https://linkedin.com/in/jeifer-gomes",
    portfolioUrl: "https://jeifer-gomes.dev",
    onboardingCompleted: true,
    targetRoleSlug: "fullstack-engineer",
    academicSubjects: [
      "Data Structures & Algorithms",
      "Database Management Systems (DBMS)",
      "Object-Oriented Programming",
      "Software Engineering",
    ],
    diagnosticScore: 84,
    diagnosticAnswers: {
      focusArea: "fullstack-engineer",
      correctCount: 4,
      totalQuestions: 4,
      completedAt: new Date().toISOString(),
    },
    xp: 6450,
    level: 14,
  };
  const existsSProf = await db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, student1Id));
  if (existsSProf.length === 0) {
    await db.insert(schema.studentProfiles).values(sProfJeifer);
  } else {
    await db.update(schema.studentProfiles).set(sProfJeifer).where(eq(schema.studentProfiles.userId, student1Id));
  }

  const existsJeiferProf = await db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.userId, jeiferId));
  if (existsJeiferProf.length === 0) {
    await db.insert(schema.studentProfiles).values({
      ...sProfJeifer,
      id: "sprof-jeifer-direct",
      userId: jeiferId,
    });
  } else {
    await db.update(schema.studentProfiles).set({ ...sProfJeifer, id: "sprof-jeifer-direct", userId: jeiferId }).where(eq(schema.studentProfiles.userId, jeiferId));
  }

  // 3. Seed Realistic Courses
  const course1 = {
    id: "crs-ai-web-eng",
    slug: "fullstack-ai-web-engineering",
    title: "Full-Stack AI Web Engineering with Next.js & Gemini",
    description: "Learn to build production-grade, AI-powered web applications from scratch using Next.js App Router, TypeScript, Drizzle ORM, Neon PostgreSQL, and Google Gemini LLMs.",
    category: "Web & AI Engineering",
    difficulty: "intermediate",
    trackId: trackWebAI.id,
    thumbnailUrl: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=600",
    instructorId: mentor1Id,
    instructorName: "Dr. Tariqul Islam",
    durationHours: 24,
    prerequisites: ["Basic JavaScript / TypeScript", "Fundamentals of HTML/CSS", "Git Basics"],
    learningOutcomes: [
      "Architect full-stack Next.js applications using React Server Components and Server Actions",
      "Model relational data with Drizzle ORM and Neon Serverless PostgreSQL",
      "Integrate Google Gemini for streaming AI chat and structured code reviews",
      "Deploy scalable serverless applications to Vercel with zero cold-start bottlenecks",
    ],
    isPublished: true,
  };

  const course2 = {
    id: "crs-dsa-mastery",
    slug: "dsa-practical-mastery",
    title: "Practical Data Structures & Algorithms for Software Engineers",
    description: "A hands-on algorithmic problem-solving course designed to prepare university students for technical interviews and clean software engineering.",
    category: "Computer Science",
    difficulty: "beginner",
    trackId: trackCS.id,
    thumbnailUrl: "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&q=80&w=600",
    instructorId: mentor2.id,
    instructorName: "Eng. Mahbubur Rahman",
    durationHours: 32,
    prerequisites: ["Basic Programming Logic (Loops, Conditionals, Functions)"],
    learningOutcomes: [
      "Master Big-O asymptotic analysis and space/time tradeoffs",
      "Implement Arrays, Linked Lists, Trees, Graphs, and Hash Maps from scratch",
      "Solve LeetCode-style algorithmic challenges using systematic problem breakdown",
    ],
    isPublished: true,
  };

  const course3 = {
    id: "crs-cloud-backend",
    slug: "cloud-backend-microservices",
    title: "Production Cloud Backend & Microservices Architecture",
    description: "Design fault-tolerant backend services, Dockerized microservices, PostgreSQL connection pooling, and REST/gRPC APIs.",
    category: "Cloud & Systems",
    difficulty: "advanced",
    trackId: trackCloudSys.id,
    thumbnailUrl: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&q=80&w=600",
    instructorId: mentor3.id,
    instructorName: "Nusrat Jahan",
    durationHours: 28,
    prerequisites: ["Relational Databases", "Node.js / Express or Go basics"],
    learningOutcomes: [
      "Architect resilient microservices with event-driven message queues",
      "Deploy containerized workloads to cloud clusters with automated CI/CD",
      "Benchmark database throughput and optimize query response times",
    ],
    isPublished: true,
    requiredTier: "pro",
  };

  const course4 = {
    id: "crs-bengali-nlp",
    slug: "bengali-nlp-foundations",
    title: "Machine Learning & Bengali NLP Foundations",
    description: "Explore neural networks, Bengali text tokenization, LLM fine-tuning, and document intelligence systems.",
    category: "AI & ML",
    difficulty: "intermediate",
    trackId: trackWebAI.id,
    thumbnailUrl: "https://images.unsplash.com/photo-1677442135703-1787eea5ce01?auto=format&fit=crop&q=80&w=600",
    instructorId: mentor1Id,
    instructorName: "Dr. Tariqul Islam",
    durationHours: 20,
    prerequisites: ["Python Basics", "Linear Algebra"],
    learningOutcomes: [
      "Tokenize and clean complex Bengali compound text",
      "Train transformer language models on curated Bengali corpora",
      "Deploy semantic search and vector retrieval pipelines",
    ],
    isPublished: true,
  };

  for (const c of [course1, course2, course3, course4]) {
    const exists = await db.select().from(schema.courses).where(eq(schema.courses.id, c.id));
    if (exists.length === 0) {
      await db.insert(schema.courses).values(c);
    } else {
      await db.update(schema.courses).set(c).where(eq(schema.courses.id, c.id));
    }
  }

  // 4. Seed Course 1 Modules & Lessons
  const mod1 = {
    id: "mod-c1-foundations",
    courseId: course1.id,
    title: "Module 1: Next.js App Router Architecture & Server Components",
    description: "Understanding Server Components, Client Components, streaming, and modern full-stack routing.",
    orderIndex: 1,
    isPublished: true,
  };

  const mod2 = {
    id: "mod-c1-persistence",
    courseId: course1.id,
    title: "Module 2: Serverless Relational Persistence with Neon & Drizzle",
    description: "Configuring Neon PostgreSQL, authoring Drizzle schemas, executing migrations, and building typed data access layers.",
    orderIndex: 2,
    isPublished: true,
  };

  const mod3 = {
    id: "mod-c1-ai",
    courseId: course1.id,
    title: "Module 3: Generative AI Integrations with Vercel AI SDK & Gemini",
    description: "Connecting Google Gemini, streaming responses, context augmentation, and building an automated code reviewer.",
    orderIndex: 3,
    isPublished: true,
  };

  const modC2 = {
    id: "mod-c2-dsa-core",
    courseId: course2.id,
    title: "Module 1: Asymptotic Analysis & Binary Search Mastery",
    description: "Transition from university Big-O proofs to O(log N) boundary-safe implementations.",
    orderIndex: 1,
    isPublished: true,
  };

  const modC3 = {
    id: "mod-c3-cloud-resilience",
    courseId: course3.id,
    title: "Module 1: Idempotent Ledgers & Distributed Concurrency",
    description: "Build fault-tolerant payment APIs and transactional invariants in production.",
    orderIndex: 1,
    isPublished: true,
  };

  for (const m of [mod1, mod2, mod3, modC2, modC3]) {
    const exists = await db.select().from(schema.modules).where(eq(schema.modules.id, m.id));
    if (exists.length === 0) {
      await db.insert(schema.modules).values(m);
    }
  }

  // Lessons for Course 1
  const lesson1 = {
    id: "les-c1-1",
    moduleId: mod1.id,
    courseId: course1.id,
    title: "1.1 Introduction to Next.js App Router & Full-Stack Thinking",
    description: "Overview of modern Next.js conventions, folder routing, layout hierarchies, and React 19 features.",
    lessonType: "video",
    youtubeVideoId: "843nec-IvW0",
    durationMinutes: 18,
    orderIndex: 1,
    contentMarkdown: `## Next.js App Router Architecture\n\nIn this lesson, we explore how Next.js unifies frontend rendering and backend logic in a single type-safe framework.\n\n### Key Concepts Covered:\n- **Server Components:** Default server execution reducing client bundle sizes.\n- **Client Components (\`"use client"\`):** Interactive UI boundaries for state, event handlers, and browser APIs.\n- **Route Handlers:** Serverless HTTP endpoints in \`app/api/\`.\n- **Server Actions:** Type-safe RPC mutations directly invokable from React forms.`,
    isPublished: true,
  };

  const lesson2 = {
    id: "les-c1-2",
    moduleId: mod1.id,
    courseId: course1.id,
    title: "1.2 Building Layouts, Navigation & The Glassmorphism Design System",
    description: "Creating responsive dashboards with Tailwind CSS v4, Montserrat typography, and accessible UI components.",
    lessonType: "reading",
    youtubeVideoId: null,
    durationMinutes: 22,
    orderIndex: 2,
    contentMarkdown: `## Design System & Accessible Layouts\n\nDesign is not merely aesthetic; in educational platforms, clean visual hierarchy accelerates learning.\n\n### Visual Principles:\n1. **High Contrast:** Ensure WCAG 2.2 AA conformance.\n2. **Clean Typography:** Using Montserrat for headings and clean sans-serif for body content.\n3. **Responsive Drawers & Navbars:** Flawless usability across mobile and desktop.`,
    isPublished: true,
  };

  const lesson3 = {
    id: "les-c1-3",
    moduleId: mod2.id,
    courseId: course1.id,
    title: "2.1 Database Modeling with Drizzle ORM & Neon PostgreSQL",
    description: "Designing normalized schemas, relationships, indexes, and connection pooling for serverless environments.",
    lessonType: "video",
    youtubeVideoId: "h19RkWxrnww",
    durationMinutes: 25,
    orderIndex: 1,
    contentMarkdown: `## Relational Schema Design\n\nWe connect Neon's serverless PostgreSQL using Drizzle ORM.\n\n\`\`\`typescript\nimport { pgTable, text, timestamp } from "drizzle-orm/pg-core";\n\nexport const courses = pgTable("courses", {\n  id: text("id").primaryKey(),\n  title: text("title").notNull(),\n  createdAt: timestamp("created_at").defaultNow(),\n});\n\`\`\``,
    isPublished: true,
  };

  const lesson4 = {
    id: "les-c1-4",
    moduleId: mod3.id,
    courseId: course1.id,
    title: "3.1 Streaming AI Responses with Google Gemini & Vercel AI SDK",
    description: "Connecting Gemini 1.5 Pro, implementing streaming UI with useChat, and injecting course context.",
    lessonType: "video",
    youtubeVideoId: "tcqEUSFnH8A",
    durationMinutes: 30,
    orderIndex: 1,
    contentMarkdown: `## AI Integration with Gemini\n\nLearn how to construct a server-side AI stream that guides learners without hallucinating or leaking sensitive environment keys.`,
    isPublished: true,
  };

  const lesson5 = {
    id: "les-c1-5",
    moduleId: mod1.id,
    courseId: course1.id,
    title: "1.3 Interactive API Scoring Coding Lab",
    description: "Write and execute deterministic route helper functions inside the sandboxed coding runner.",
    lessonType: "coding_lab",
    durationMinutes: 20,
    orderIndex: 3,
    contentMarkdown: `## Interactive JavaScript Coding Lab\n\nComplete \`calculateScore(passed, total)\` so it returns an integer percentage between \`0\` and \`100\`. Click **Run & Save** to test against the automated suite, then run **AI Code Review**.`,
    starterCode: `function calculateScore(passed, total) {\n  if (!total || total <= 0) return 0;\n  return Math.round((passed / total) * 100);\n}`,
    solutionCode: `function calculateScore(passed, total) {\n  if (!total || total <= 0) return 0;\n  return Math.round((passed / total) * 100);\n}`,
    testCases: [
      { id: "tc-c1-1", name: "Full Pass Percentage", input: "calculateScore(4, 4)", expected: "100" },
      { id: "tc-c1-2", name: "Partial Pass Rounding", input: "calculateScore(2, 3)", expected: "67" },
      { id: "tc-c1-3", name: "Zero Total Guard", input: "calculateScore(0, 0)", expected: "0" },
    ],
    isPublished: true,
  };

  const lessonC2Concept = {
    id: "les-c2-1",
    moduleId: modC2.id,
    courseId: course2.id,
    title: "1.1 From Discrete Math Loops to Binary Search Invariants",
    description: "Why integer overflow and empty-array boundaries trip up production search endpoints.",
    lessonType: "reading",
    youtubeVideoId: null,
    durationMinutes: 15,
    orderIndex: 1,
    contentMarkdown: `## Loop Invariants in Engineering\n\nBinary Search cuts search latency from \`O(N)\` to \`O(log N)\`—finding a user across 1 billion sorted records in at most 30 iterations.\n\n### Always Check Three Edge Cases:\n1. Empty array \`[]\`\n2. Target strictly smaller than \`arr[0]\` or larger than \`arr[arr.length - 1]\`\n3. Safe midpoint: \`low + Math.floor((high - low) / 2)\``,
    isPublished: true,
  };

  const lessonC2Lab = {
    id: "les-c2-2",
    moduleId: modC2.id,
    courseId: course2.id,
    title: "1.2 Coding Lab: Boundary-Safe Binary Search",
    description: "Implement binarySearch(nums, target) returning index or -1 cleanly across empty & missing inputs.",
    lessonType: "coding_lab",
    durationMinutes: 25,
    orderIndex: 2,
    contentMarkdown: `## Binary Search Lab\n\nImplement \`binarySearch(nums, target)\` using O(log N) binary search.\n- Return the 0-based index if found.\n- Return \`-1\` for empty arrays or missing elements.`,
    starterCode: `function binarySearch(nums, target) {\n  if (!Array.isArray(nums) || nums.length === 0) return -1;\n  let low = 0;\n  let high = nums.length - 1;\n  while (low <= high) {\n    const mid = low + Math.floor((high - low) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}`,
    solutionCode: `function binarySearch(nums, target) {\n  if (!Array.isArray(nums) || nums.length === 0) return -1;\n  let low = 0;\n  let high = nums.length - 1;\n  while (low <= high) {\n    const mid = low + Math.floor((high - low) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}`,
    testCases: [
      { id: "tc-c2-1", name: "Find Middle/Upper Target", input: "binarySearch([2, 5, 8, 12, 19], 12)", expected: "3" },
      { id: "tc-c2-2", name: "Edge Case: Empty Input", input: "binarySearch([], 7)", expected: "-1" },
      { id: "tc-c2-3", name: "Edge Case: Missing Target", input: "binarySearch([1, 3, 5], 4)", expected: "-1" },
    ],
    isPublished: true,
  };

  const lessonC3Concept = {
    id: "les-c3-1",
    moduleId: modC3.id,
    courseId: course3.id,
    title: "1.1 Atomic Ledger Transfers & Replay Protection",
    description: "Bridge university DBMS concurrency control with production fintech webhook ledgers.",
    lessonType: "reading",
    youtubeVideoId: null,
    durationMinutes: 18,
    orderIndex: 1,
    contentMarkdown: `## Idempotency in Distributed Systems\n\nMobile financial webhooks (e.g., bKash/Nagad/Stripe) guarantee **at-least-once delivery**.\n\n- Persist every \`eventId\` in a UNIQUE-indexed table inside the same DB transaction.\n- Guard non-positive or insufficient balance debits before mutating accounts.`,
    isPublished: true,
  };

  const lessonC3Lab = {
    id: "les-c3-2",
    moduleId: modC3.id,
    courseId: course3.id,
    title: "1.2 Coding Lab: Atomic Balance Guard",
    description: "Write validateTransfer(balance, amount) rejecting overdrafts, negative amounts, and NaN.",
    lessonType: "coding_lab",
    durationMinutes: 20,
    orderIndex: 2,
    contentMarkdown: `## Atomic Balance Validation Lab\n\nImplement \`validateTransfer(balance, amount)\` so it returns \`"ok"\` only when both inputs are finite numbers, \`amount > 0\`, and \`balance >= amount\`; otherwise return \`"rejected"\`.`,
    starterCode: `function validateTransfer(balance, amount) {\n  if (!Number.isFinite(balance) || !Number.isFinite(amount)) return "rejected";\n  if (amount <= 0 || balance < amount) return "rejected";\n  return "ok";\n}`,
    solutionCode: `function validateTransfer(balance, amount) {\n  if (!Number.isFinite(balance) || !Number.isFinite(amount)) return "rejected";\n  if (amount <= 0 || balance < amount) return "rejected";\n  return "ok";\n}`,
    testCases: [
      { id: "tc-c3-1", name: "Valid Transfer", input: 'validateTransfer(500, 120)', expected: "ok" },
      { id: "tc-c3-2", name: "Edge Case: Zero Amount Rejected", input: 'validateTransfer(500, 0)', expected: "rejected" },
      { id: "tc-c3-3", name: "Edge Case: Overdraft Rejected", input: 'validateTransfer(100, 150)', expected: "rejected" },
    ],
    isPublished: true,
  };

  for (const l of [lesson1, lesson2, lesson3, lesson4, lesson5, lessonC2Concept, lessonC2Lab, lessonC3Concept, lessonC3Lab]) {
    const exists = await db.select().from(schema.lessons).where(eq(schema.lessons.id, l.id));
    if (exists.length === 0) {
      await db.insert(schema.lessons).values(l);
    }
  }

  // 5. Seed Realistic Projects
  const proj1 = {
    id: "proj-ai-code-reviewer",
    slug: "ai-code-reviewer-saas",
    title: "Autonomous AI Code Reviewer Platform",
    description: "Build an automated full-stack application that ingests GitHub repository commits, parses AST syntax, and generates structured code-quality feedback with Google Gemini.",
    difficulty: "intermediate",
    technologies: ["Next.js", "TypeScript", "Drizzle ORM", "Neon PostgreSQL", "Google Gemini"],
    learningObjectives: [
      "Implement GitHub webhook ingestion and repository URL verification",
      "Design relational schemas for pull requests, reviews, and line-item comments",
      "Deploy real-time streaming feedback and PDF summary reports",
    ],
    instructionsMarkdown: `## Capstone Instructions: AI Code Reviewer\n\n### Objective:\nCreate an interactive dashboard allowing developers to submit their code or GitHub PR links for automated review.\n\n### Requirements:\n1. **Authentication:** Student sign-in.\n2. **Submission Form:** Input GitHub URL with regex validation.\n3. **AI Pipeline:** Pass code to Gemini with strict JSON schema output.\n4. **Persistent Review:** Store findings, severity, and recommendations in PostgreSQL.`,
    starterRepoUrl: "https://github.com/qbitx/ai-code-reviewer-starter",
    estimatedHours: 25,
    isPublished: true,
  };

  const proj2 = {
    id: "proj-distributed-kv-cache",
    slug: "distributed-kv-cache-engine",
    title: "Distributed Key-Value In-Memory Cache",
    description: "Design a high-throughput in-memory caching engine featuring TTL expiration, LRU eviction policy, and Raft consensus replication.",
    difficulty: "advanced",
    technologies: ["TypeScript", "Node.js", "Docker", "Algorithms"],
    learningObjectives: [
      "Implement concurrent hash map data structures with thread-safe lock management",
      "Build LRU doubly linked list eviction algorithms with O(1) performance",
      "Benchmark throughput and latency under concurrent read/write workloads",
    ],
    instructionsMarkdown: `## Capstone Instructions: Distributed KV Cache\n\n### Objective:\nConstruct an in-memory key-value store with LRU eviction and TCP/HTTP server interfaces.`,
    starterRepoUrl: "https://github.com/qbitx/kv-cache-starter",
    estimatedHours: 35,
    isPublished: true,
  };

  const proj3 = {
    id: "proj-bkash-ledger",
    slug: "bkash-nagad-payment-ledger",
    title: "bKash/Nagad Real-Time Payment Gateway & Ledger Simulator",
    description: "High-concurrency digital wallet ledger simulating instant mobile financial services (MFS), idempotent webhook callbacks, and double-entry accounting reconciliation.",
    difficulty: "intermediate" as const,
    technologies: ["Next.js", "TypeScript", "Neon PostgreSQL", "ACID Transactions", "Webhooks"],
    learningObjectives: [
      "Implement double-entry bookkeeping ledger with transactional row-level locks",
      "Author idempotent webhook dispatchers with SHA-256 HMAC signature verification",
      "Build merchant settlement workflows and real-time transaction reconciliation dashboards",
    ],
    instructionsMarkdown: `## Capstone Instructions: bKash/Nagad Payment Ledger\n\n### Objective:\nConstruct a fault-tolerant MFS payment simulator handling concurrent debit/credit operations with zero balance drift.`,
    starterRepoUrl: "https://github.com/qbitx/bkash-ledger-starter",
    estimatedHours: 30,
    isPublished: true,
  };

  const proj4 = {
    id: "proj-dhaka-traffic",
    slug: "dhaka-traffic-flow-optimizer",
    title: "Dhaka Smart Traffic Flow Optimizer & Route Planning Engine",
    description: "Real-time traffic congestion analysis and shortest-path routing optimization engine modeled on Dhaka's arterial road networks, flyovers, and elevated expressways.",
    difficulty: "advanced" as const,
    technologies: ["Python", "FastAPI", "Graph Theory", "A* Search", "Next.js"],
    learningObjectives: [
      "Model multi-modal urban transit networks with weighted directed graphs",
      "Implement Dijkstra and A* pathfinding with real-time bottleneck weights",
      "Visualize route congestion heatmaps and simulated transit travel times",
    ],
    instructionsMarkdown: `## Capstone Instructions: Dhaka Smart Traffic\n\n### Objective:\nOptimize urban traffic routing across Mohakhali, Farmgate, and Mirpur intersections using dynamic graph weights.`,
    starterRepoUrl: "https://github.com/qbitx/dhaka-traffic-starter",
    estimatedHours: 40,
    isPublished: true,
  };

  const proj5 = {
    id: "proj-bangla-ocr",
    slug: "bangla-ocr-document-digitizer",
    title: "AI-Powered Bangla OCR & Document Digitizer Platform",
    description: "Computer vision and LLM-powered document intelligence platform for converting scanned Bengali academic textbooks, government circulars, and manuscripts into searchable text.",
    difficulty: "intermediate" as const,
    technologies: ["Next.js", "TypeScript", "Google Gemini", "Tesseract", "Tailwind CSS"],
    learningObjectives: [
      "Process high-resolution Bengali document scans and apply adaptive thresholding",
      "Integrate Gemini Vision models for nuanced Bengali grammatical correction",
      "Export structured searchable PDF and Markdown outputs with citation anchors",
    ],
    instructionsMarkdown: `## Capstone Instructions: Bangla OCR Digitizer\n\n### Objective:\nBuild a full-stack document pipeline capable of parsing complex Bengali compound letters (যুক্তবর্ণ) with 95%+ accuracy.`,
    starterRepoUrl: "https://github.com/qbitx/bangla-ocr-starter",
    estimatedHours: 28,
    isPublished: true,
  };

  const proj6 = {
    id: "proj-chaldal-inventory",
    slug: "chaldal-grocery-logistics-hub",
    title: "Chaldal-Style Real-Time Grocery Inventory & Cold-Chain Logistics Hub",
    description: "Full-stack warehousing inventory system featuring live stock reservation, FIFO warehouse dispatching, cold-chain temperature alerts, and delivery route tracking.",
    difficulty: "beginner" as const,
    technologies: ["React", "TypeScript", "Neon PostgreSQL", "Drizzle ORM"],
    learningObjectives: [
      "Design normalized inventory tables with atomic reservation decrements",
      "Build batch packing lists and micro-fulfillment dispatch pipelines",
      "Implement real-time delivery status dashboards with driver assignment",
    ],
    instructionsMarkdown: `## Capstone Instructions: Grocery Inventory Hub\n\n### Objective:\nConstruct a responsive warehouse operations portal handling stock replenishment and perishable item expiration tracking.`,
    starterRepoUrl: "https://github.com/qbitx/chaldal-inventory-starter",
    estimatedHours: 20,
    isPublished: true,
  };

  for (const p of [proj1, proj2, proj3, proj4, proj5, proj6]) {
    const exists = await db.select().from(schema.projects).where(eq(schema.projects.id, p.id));
    if (exists.length === 0) {
      await db.insert(schema.projects).values(p);
    } else {
      await db.update(schema.projects).set(p).where(eq(schema.projects.id, p.id));
    }
  }

  // Milestones for Project 1 & Project 3
  const m1 = {
    id: "ms-p1-1",
    projectId: proj1.id,
    title: "Milestone 1: Schema Architecture & GitHub URL Parser",
    description: "Set up the database tables for submissions and implement regex validation for repository URLs.",
    orderIndex: 1,
    requirements: ["Validate github.com/:owner/:repo URLs", "Create submission record in PostgreSQL with pending status"],
  };

  const m2 = {
    id: "ms-p1-2",
    projectId: proj1.id,
    title: "Milestone 2: Gemini Prompt Engineering & Structured Review Engine",
    description: "Integrate Google Gemini using Vercel AI SDK to generate structured code review findings.",
    orderIndex: 2,
    requirements: ["Define Zod schema for code review findings", "Enforce timeout and error handling"],
  };

  const m3 = {
    id: "ms-p1-3",
    projectId: proj1.id,
    title: "Milestone 3: Review Dashboard & Feedback Display",
    description: "Build an interactive UI displaying code findings with severity badges and suggested code diffs.",
    orderIndex: 3,
    requirements: ["Display findings grouped by category (Security, Performance, Style)", "Support mentor manual override grades"],
  };

  const mBkash1 = {
    id: "ms-bkash-1",
    projectId: proj3.id,
    title: "Milestone 1: Double-Entry Ledger Schema & ACID Transactions",
    description: "Author Drizzle schema with accounts, journal entries, and transactional rollback guarantees.",
    orderIndex: 1,
    requirements: ["Design atomic transfer transaction in PostgreSQL", "Enforce non-negative account balances"],
  };

  const mBkash2 = {
    id: "ms-bkash-2",
    projectId: proj3.id,
    title: "Milestone 2: Idempotent Webhook Processing Engine",
    description: "Build HMAC-SHA256 signature verification and replay attack protection for payment callbacks.",
    orderIndex: 2,
    requirements: ["Verify webhook signatures with timing-safe comparison", "Store idempotency keys with TTL"],
  };

  const mTraffic1 = {
    id: "ms-traffic-1",
    projectId: proj4.id,
    title: "Milestone 1: Weighted Dhaka Road Graph Model",
    description: "Represent Mohakhali, Farmgate, and Mirpur intersections as an adjacency graph with peak-hour latency weights.",
    orderIndex: 1,
    requirements: [
      "Model nodes and directed weighted edges in JSON or PostgreSQL",
      "Include unit check verifying zero-weight / disconnected node handling",
    ],
  };

  const mTraffic2 = {
    id: "ms-traffic-2",
    projectId: proj4.id,
    title: "Milestone 2: Dijkstra & A* Shortest-Path API Endpoint",
    description: "Compute shortest travel time route and congested bottleneck warnings across transit hops.",
    orderIndex: 2,
    requirements: [
      "Return deterministic route array + estimated minutes",
      "Pass performance benchmark across 500+ synthetic intersections",
    ],
  };

  for (const ms of [m1, m2, m3, mBkash1, mBkash2, mTraffic1, mTraffic2]) {
    const exists = await db.select().from(schema.projectMilestones).where(eq(schema.projectMilestones.id, ms.id));
    if (exists.length === 0) {
      await db.insert(schema.projectMilestones).values(ms);
    }
  }

  // 6. Seed Course Enrollments for Jeifer Gomes and classmates
  const enrollmentsToSeed = [
    {
      id: "enr-jeifer-c1",
      userId: student1Id,
      courseId: course1.id,
      status: "active",
      progressPercent: 85,
      enrolledAt: new Date(Date.now() - 30 * 86400000),
    },
    {
      id: "enr-jeifer-c2",
      userId: student1Id,
      courseId: course2.id,
      status: "active",
      progressPercent: 92,
      enrolledAt: new Date(Date.now() - 25 * 86400000),
    },
    {
      id: "enr-jeifer-c3",
      userId: student1Id,
      courseId: course3.id,
      status: "active",
      progressPercent: 60,
      enrolledAt: new Date(Date.now() - 15 * 86400000),
    },
    {
      id: "enr-jeifer-c4",
      userId: student1Id,
      courseId: course4.id,
      status: "active",
      progressPercent: 40,
      enrolledAt: new Date(Date.now() - 10 * 86400000),
    },
    // Also seed enrollments for dedicated jeiferId
    {
      id: "enr-jeifer-dir-c1",
      userId: jeiferId,
      courseId: course1.id,
      status: "active",
      progressPercent: 85,
      enrolledAt: new Date(Date.now() - 30 * 86400000),
    },
    {
      id: "enr-jeifer-dir-c2",
      userId: jeiferId,
      courseId: course2.id,
      status: "active",
      progressPercent: 92,
      enrolledAt: new Date(Date.now() - 25 * 86400000),
    },
    {
      id: "enr-anika-c1",
      userId: "usr-student-anika",
      courseId: course1.id,
      status: "active",
      progressPercent: 45,
      enrolledAt: new Date(Date.now() - 14 * 86400000),
    },
    {
      id: "enr-nafis-c2",
      userId: "usr-student-nafis",
      courseId: course2.id,
      status: "active",
      progressPercent: 30,
      enrolledAt: new Date(Date.now() - 10 * 86400000),
    },
  ];

  for (const enr of enrollmentsToSeed) {
    const exists = await db.select().from(schema.enrollments).where(eq(schema.enrollments.id, enr.id));
    if (exists.length === 0) {
      await db.insert(schema.enrollments).values(enr);
    }
  }

  // 6.5 Seed Lesson Progress for Jeifer Gomes
  for (const uId of [student1Id, jeiferId]) {
    const lessonsCompleted = [
      { id: `lp-${uId}-l1`, userId: uId, lessonId: lesson1.id, courseId: course1.id, isCompleted: true, watchTimeSeconds: 1080 },
      { id: `lp-${uId}-l2`, userId: uId, lessonId: lesson2.id, courseId: course1.id, isCompleted: true, watchTimeSeconds: 1320 },
      { id: `lp-${uId}-l3`, userId: uId, lessonId: lesson3.id, courseId: course1.id, isCompleted: true, watchTimeSeconds: 1500 },
      { id: `lp-${uId}-l4`, userId: uId, lessonId: lesson4.id, courseId: course1.id, isCompleted: true, watchTimeSeconds: 1800 },
    ];
    for (const lp of lessonsCompleted) {
      const exists = await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.id, lp.id));
      if (exists.length === 0) {
        await db.insert(schema.lessonProgress).values(lp);
      }
    }
  }

  // 7. Seed Project Enrollments & Submissions for Jeifer Gomes
  const projEnrollmentsToSeed = [
    {
      id: "penr-jeifer-bkash",
      userId: student1Id,
      projectId: proj3.id,
      status: "submitted",
      currentMilestone: 2,
      startedAt: new Date(Date.now() - 15 * 86400000),
    },
    {
      id: "penr-jeifer-ai-rev",
      userId: student1Id,
      projectId: proj1.id,
      status: "completed",
      currentMilestone: 3,
      startedAt: new Date(Date.now() - 22 * 86400000),
      completedAt: new Date(Date.now() - 3 * 86400000),
    },
    {
      id: "penr-jeifer-dhaka",
      userId: student1Id,
      projectId: proj4.id,
      status: "in_progress",
      currentMilestone: 1,
      startedAt: new Date(Date.now() - 8 * 86400000),
    },
    {
      id: "penr-jeifer-ocr",
      userId: student1Id,
      projectId: proj5.id,
      status: "in_progress",
      currentMilestone: 1,
      startedAt: new Date(Date.now() - 5 * 86400000),
    },
    // Also for dedicated jeiferId
    {
      id: "penr-jeifer-dir-bkash",
      userId: jeiferId,
      projectId: proj3.id,
      status: "submitted",
      currentMilestone: 2,
      startedAt: new Date(Date.now() - 15 * 86400000),
    },
    {
      id: "penr-jeifer-dir-ai-rev",
      userId: jeiferId,
      projectId: proj1.id,
      status: "completed",
      currentMilestone: 3,
      startedAt: new Date(Date.now() - 22 * 86400000),
      completedAt: new Date(Date.now() - 3 * 86400000),
    },
  ];

  for (const pe of projEnrollmentsToSeed) {
    const exists = await db.select().from(schema.projectEnrollments).where(eq(schema.projectEnrollments.id, pe.id));
    if (exists.length === 0) {
      await db.insert(schema.projectEnrollments).values(pe);
    }
  }

  // Project Submissions & Reviews for Jeifer Gomes
  const sub1 = {
    id: "sub-bkash-jeifer",
    projectId: proj3.id,
    userId: student1Id,
    githubRepoUrl: "https://github.com/jeifer-gomes/bkash-ledger-simulator",
    liveDemoUrl: "https://bkash-ledger-jeifer.vercel.app",
    notes: "Implemented double-entry accounting with PostgreSQL row-level locks, HMAC webhook verification, and automated reconciliation reports.",
    status: "reviewed",
    submittedAt: new Date(Date.now() - 2 * 86400000),
  };

  const subExists = await db.select().from(schema.projectSubmissions).where(eq(schema.projectSubmissions.id, sub1.id));
  if (subExists.length === 0) {
    await db.insert(schema.projectSubmissions).values(sub1);

    await db.insert(schema.projectReviews).values({
      id: "rev-bkash-jeifer",
      submissionId: sub1.id,
      reviewerId: mentor1Id,
      score: 96,
      feedbackMarkdown: "### Outstanding Engineering Quality, Jeifer!\n- **Idempotency**: Excellent handling of duplicate transaction requests.\n- **ACID Integrity**: Row locks prevent race conditions during concurrent transfers.\n- **Recommendation**: Consider adding Redis cache for read-heavy account balance queries.",
      status: "approved",
      reviewedAt: new Date(Date.now() - 86400000),
    });
  }

  const sub2 = {
    id: "sub-ai-rev-jeifer",
    projectId: proj1.id,
    userId: student1Id,
    githubRepoUrl: "https://github.com/jeifer-gomes/ai-code-reviewer-platform",
    liveDemoUrl: "https://ai-reviewer-jeifer.vercel.app",
    notes: "Full-stack automated code reviewer with TypeScript AST parser, rule-based heuristics, and Google Gemini LLM feedback stream.",
    status: "reviewed",
    submittedAt: new Date(Date.now() - 5 * 86400000),
  };

  const sub2Exists = await db.select().from(schema.projectSubmissions).where(eq(schema.projectSubmissions.id, sub2.id));
  if (sub2Exists.length === 0) {
    await db.insert(schema.projectSubmissions).values(sub2);

    await db.insert(schema.projectReviews).values({
      id: "rev-ai-rev-jeifer",
      submissionId: sub2.id,
      reviewerId: mentor2.id,
      score: 98,
      feedbackMarkdown: "### Exceptional Capstone Project!\n- **Architecture**: Clean modular Next.js App Router design.\n- **Parsing**: TypeScript compiler API traversal operates reliably.\n- **Mentorship**: Promoted to senior review showcase.",
      status: "approved",
      reviewedAt: new Date(Date.now() - 3 * 86400000),
    });
  }

  // 8. Seed Audit Logs
  const auditLogsToSeed = [
    {
      id: "audit-seed-1",
      actorId: mentor1Id,
      actorName: "Dr. Tariqul Islam",
      actorRole: "mentor",
      actionType: "PROJECT_SUBMISSION_GRADED",
      action: "Graded bKash Payment Ledger Capstone",
      targetId: sub1.id,
      targetType: "project_submission",
      details: { score: 96, studentName: "Jeifer Gomes" },
      createdAt: new Date(Date.now() - 86400000),
    },
    {
      id: "audit-seed-2",
      actorId: mentor2.id,
      actorName: "Eng. Mahbubur Rahman",
      actorRole: "mentor",
      actionType: "OFFICE_HOURS_SCHEDULED",
      action: "Scheduled Algorithm & Competitive Programming Clinic",
      targetId: "oh-buet-1",
      targetType: "office_hour",
      details: { location: "BUET ECE Building Lab 502 / Google Meet" },
      createdAt: new Date(Date.now() - 2 * 86400000),
    },
    {
      id: "audit-seed-3",
      actorId: adminId,
      actorName: "System Super Admin",
      actorRole: "super_admin",
      actionType: "ORGANIZATION_REGISTERED",
      action: "Registered Notre Dame University Bangladesh",
      targetId: "org-ndub",
      targetType: "organization",
      details: { domain: "ndub.edu.bd", status: "active" },
      createdAt: new Date(Date.now() - 30 * 86400000),
    },
  ];

  for (const log of auditLogsToSeed) {
    const exists = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.id, log.id));
    if (exists.length === 0) {
      await db.insert(schema.auditLogs).values(log);
    }
  }

  // 8.5 Seed Notifications for Jeifer Gomes
  for (const uId of [student1Id, jeiferId]) {
    const userNotifications = [
      {
        id: `notif-${uId}-1`,
        userId: uId,
        title: "Faculty Feedback Received",
        message: "Dr. Tariqul Islam approved and scored your bKash Payment Ledger project (96/100).",
        type: "success",
        linkUrl: "/student/dashboard",
        isRead: false,
        createdAt: new Date(Date.now() - 15 * 60000),
      },
      {
        id: `notif-${uId}-2`,
        userId: uId,
        title: "Assignment Graded: DSA Lab #4",
        message: "Eng. Mahbubur Rahman graded your Binary Trees & Graph Traversal assignment (95/100 - Grade A).",
        type: "info",
        linkUrl: "/student/dashboard",
        isRead: false,
        createdAt: new Date(Date.now() - 2 * 3600000),
      },
      {
        id: `notif-${uId}-3`,
        userId: uId,
        title: "🔥 14-Day Learning Streak!",
        message: "Congratulations Jeifer! You maintained a 14-day study streak. +250 XP awarded.",
        type: "success",
        linkUrl: "/student/dashboard",
        isRead: true,
        createdAt: new Date(Date.now() - 6 * 3600000),
      },
    ];

    for (const notif of userNotifications) {
      const exists = await db.select().from(schema.notifications).where(eq(schema.notifications.id, notif.id));
      if (exists.length === 0) {
        await db.insert(schema.notifications).values(notif);
      }
    }
  }

  // 8.6 Seed Workspace Records for Jeifer Gomes
  for (const uId of [student1Id, jeiferId]) {
    const notes = [
      {
        id: `note-${uId}-1`,
        userId: uId,
        courseId: course1.id,
        lessonId: lesson1.id,
        title: "Next.js App Router Architecture & RSC Boundaries",
        content: "React Server Components execute strictly on the server and stream HTML over the wire. Keep client components lightweight and localized to interactive leaves.",
        tags: ["Next.js", "React 19", "Architecture"],
        isPinned: true,
      },
      {
        id: `note-${uId}-2`,
        userId: uId,
        courseId: course3.id,
        lessonId: lesson3.id,
        title: "PostgreSQL B-Tree vs BRIN Indexes for FinTech Ledgers",
        content: "For high-volume transaction ledgers with monotonically increasing timestamps, BRIN indexes reduce index size by over 90% while retaining fast range scans.",
        tags: ["PostgreSQL", "Database", "FinTech"],
        isPinned: false,
      },
    ];

    for (const n of notes) {
      const exists = await db.select().from(schema.workspaceNotes).where(eq(schema.workspaceNotes.id, n.id));
      if (exists.length === 0) {
        await db.insert(schema.workspaceNotes).values(n);
      }
    }

    const bookmarks = [
      {
        id: `bmk-${uId}-1`,
        userId: uId,
        courseId: course1.id,
        lessonId: lesson4.id,
        title: "Streaming AI Responses with Google Gemini",
        timestampSeconds: 420,
        note: "Important section on handling backpressure and tool-call token limits.",
      },
    ];

    for (const b of bookmarks) {
      const exists = await db.select().from(schema.workspaceBookmarks).where(eq(schema.workspaceBookmarks.id, b.id));
      if (exists.length === 0) {
        await db.insert(schema.workspaceBookmarks).values(b);
      }
    }

    const discussion = {
      id: `disc-${uId}-1`,
      lessonId: lesson3.id,
      authorId: uId,
      authorName: "Jeifer Gomes",
      title: "Preventing Race Conditions in High-Volume MFS Webhook Handlers",
      content: "When handling concurrent bKash callbacks for the same merchant account, how should we structure row-level locks in Drizzle ORM to avoid deadlocks?",
      upvotes: 18,
    };

    const discExists = await db.select().from(schema.workspaceDiscussions).where(eq(schema.workspaceDiscussions.id, discussion.id));
    if (discExists.length === 0) {
      await db.insert(schema.workspaceDiscussions).values(discussion);

      await db.insert(schema.workspaceDiscussionReplies).values({
        id: `reply-${uId}-1`,
        discussionId: discussion.id,
        authorId: mentor1Id,
        authorName: "Dr. Tariqul Islam",
        content: "Excellent question Jeifer! You should acquire deterministic locks by sorting account IDs before executing `SELECT FOR UPDATE`. Combining that with an idempotency key table in PostgreSQL ensures zero duplicate balance adjustments.",
        upvotes: 12,
      });
    }
  }

  // 9. Seed Assessment Questions for Course 1, Lesson 1
  const assessment1 = {
    id: "asm-c1-l1",
    lessonId: lesson1.id,
    courseId: course1.id,
    title: "Next.js App Router Architecture Checkpoint",
    description: "Test your understanding of Server Components, Client Components, and routing boundaries.",
    passingScore: 70,
  };

  const asmExists = await db.select().from(schema.assessments).where(eq(schema.assessments.id, assessment1.id));
  if (asmExists.length === 0) {
    await db.insert(schema.assessments).values(assessment1);

    const q1 = {
      id: "q-c1-1",
      assessmentId: assessment1.id,
      questionText: "Which of the following statements about React Server Components in Next.js is TRUE?",
      options: [
        { id: 0, text: "Server Components increase client JavaScript bundle size." },
        { id: 1, text: "Server Components execute strictly on the server and do not ship JavaScript to the client by default." },
        { id: 2, text: "Server Components can use useState and useEffect hooks directly." },
        { id: 3, text: "Server Components cannot fetch data from databases directly." },
      ],
      correctOptionIndex: 1,
      explanation: "React Server Components run only on the server, allowing direct database access and zero client-bundle overhead.",
      orderIndex: 1,
    };

    const q2 = {
      id: "q-c1-2",
      assessmentId: assessment1.id,
      questionText: "What directive must be added at the top of a file in Next.js to enable client-side interactivity like useState?",
      options: [
        { id: 0, text: '"use client"' },
        { id: 1, text: '"use server"' },
        { id: 2, text: '"use browser"' },
        { id: 3, text: '"client-side"' },
      ],
      correctOptionIndex: 0,
      explanation: 'The "use client" directive marks the boundary between Server Components and Client Components in Next.js.',
      orderIndex: 2,
    };

    await db.insert(schema.assessmentQuestions).values([q1, q2]);
  }

  // 10. Seed Additional Course Assessments & Attempts for Jeifer Gomes
  const assessment2 = {
    id: "ass-dsa-trees",
    courseId: course2.id,
    title: "DSA Lab #4 — Binary Trees & Graph Traversal",
    description: "Assess tree traversals, height balancing, and Dijkstra shortest path implementations.",
    passingScore: 70,
  };
  const asm2Exists = await db.select().from(schema.assessments).where(eq(schema.assessments.id, assessment2.id));
  if (asm2Exists.length === 0) {
    await db.insert(schema.assessments).values(assessment2);
    await db.insert(schema.assessmentQuestions).values([
      {
        id: "q-dsa-1",
        assessmentId: assessment2.id,
        questionText: "What is the worst-case time complexity of searching in an unbalanced Binary Search Tree (BST)?",
        options: [
          { id: 0, text: "O(log n)" },
          { id: 1, text: "O(n)" },
          { id: 2, text: "O(1)" },
          { id: 3, text: "O(n log n)" },
        ],
        correctOptionIndex: 1,
        explanation: "In an unbalanced (skewed) BST, searching degrades to linear traversal O(n).",
        orderIndex: 1,
      },
    ]);
  }

  const assessment3 = {
    id: "ass-cloud-webhook",
    courseId: course3.id,
    title: "bKash Idempotent Webhook Verification Engine",
    description: "Assess HMAC-SHA256 signatures, retry backoffs, and row-level locking.",
    passingScore: 75,
  };
  const asm3Exists = await db.select().from(schema.assessments).where(eq(schema.assessments.id, assessment3.id));
  if (asm3Exists.length === 0) {
    await db.insert(schema.assessments).values(assessment3);
  }

  // Seed Assessment Attempts for Jeifer Gomes
  for (const uId of [student1Id, jeiferId]) {
    const attempts: Array<typeof schema.assessmentAttempts.$inferInsert> = [
      {
        id: `att-${uId}-c1`,
        assessmentId: assessment1.id,
        userId: uId,
        score: 98,
        passed: true,
        answers: { "0": 1, "1": 0 },
      },
      {
        id: `att-${uId}-dsa`,
        assessmentId: assessment2.id,
        userId: uId,
        score: 95,
        passed: true,
        answers: { "0": 1 },
      },
      {
        id: `att-${uId}-cloud`,
        assessmentId: assessment3.id,
        userId: uId,
        score: 92,
        passed: true,
        answers: { "0": 0 },
      },
    ];

    for (const att of attempts) {
      const exists = await db.select().from(schema.assessmentAttempts).where(eq(schema.assessmentAttempts.id, att.id));
      if (exists.length === 0) {
        await db.insert(schema.assessmentAttempts).values(att);
      }
    }
  }

  // 11. Seed Phase 2 Governance, Mentor Success, Career, GitHub, Support & Automation Tables
  // Organizations
  const orgSeeds = [
    { id: "org-ndub", name: "Notre Dame University Bangladesh (NDUB)", type: "university", domain: "ndub.edu.bd", contactEmail: "cse@ndub.edu.bd", city: "Dhaka", memberCount: 420, activeSeats: 500, status: "active" },
    { id: "org-buet-lab", name: "BUET Distributed Systems Lab", type: "research_lab", domain: "cse.buet.ac.bd", contactEmail: "systems@buet.ac.bd", city: "Dhaka", memberCount: 165, activeSeats: 250, status: "active" },
    { id: "org-du-iit", name: "University of Dhaka — IIT", type: "university", domain: "iit.du.ac.bd", contactEmail: "office@iit.du.ac.bd", city: "Dhaka", memberCount: 310, activeSeats: 400, status: "active" },
    { id: "org-bs23", name: "Brain Station 23 Engineering Guild", type: "corporate", domain: "brainstation-23.com", contactEmail: "talent@brainstation-23.com", city: "Dhaka", memberCount: 85, activeSeats: 150, status: "pending" },
  ];
  for (const org of orgSeeds) {
    await db.insert(schema.organizations).values(org).onConflictDoNothing();
  }

  // Feature Flags
  const flagSeeds = [
    { id: "flag-1", key: "ai_mentor", name: "AI Mentor Engine 24/7", description: "Enable AI Assistant for students & mentors", isEnabled: true, updatedBy: adminId },
    { id: "flag-2", key: "team_kanban", name: "Team Capstone Kanban", description: "Enable team sprint progress tracking", isEnabled: true, updatedBy: adminId },
    { id: "flag-3", key: "cert_auto_issue", name: "Certificate Auto-Issuance", description: "Automatically issue certificates on 100% progress", isEnabled: false, updatedBy: adminId },
    { id: "flag-4", key: "maintenance_mode", name: "Platform Maintenance Mode", description: "Restrict non-admin access for system upgrades", isEnabled: false, updatedBy: adminId },
  ];
  for (const f of flagSeeds) {
    await db.insert(schema.featureFlags).values(f).onConflictDoNothing();
  }

  // Moderation Reports
  const modSeeds = [
    {
      id: "mod-rep-1",
      targetType: "discussion",
      targetId: "disc-c1-1",
      targetTitle: "Async Server Component serialization question in Next.js 16",
      contentExcerpt: "Anyone tried passing raw Date objects across client boundary? Here is a quick debug thread...",
      reportedUserId: "usr-student-nafis",
      reportedUserName: "Nafis Fuad",
      reporterId: mentor1Id,
      reporterName: "Dr. Tariqul Islam",
      reason: "Needs mentor verification tag for architecture recommendation",
      severity: "low",
      status: "pending",
    },
    {
      id: "mod-rep-2",
      targetType: "submission",
      targetId: "sub-review-2",
      targetTitle: "Hardcoded API endpoint screenshot shared in public repo comment",
      contentExcerpt: "Possible staging token pasted inside markdown snippet — please verify sanitization.",
      reportedUserId: "usr-student-sumaiya",
      reportedUserName: "Sumaiya Rahman",
      reporterId: mentor3.id,
      reporterName: "Nusrat Jahan",
      reason: "Potential secret exposure in submission notes",
      severity: "high",
      status: "pending",
    },
  ];
  for (const rep of modSeeds) {
    await db.insert(schema.moderationReports).values(rep).onConflictDoNothing();
  }

  // Initial Audit Logs
  const auditSeeds = [
    {
      id: "audit-seed-1",
      actorId: adminId,
      actorName: "Platform Administrator",
      actorRole: "super_admin",
      actionType: "CURRICULUM_SEEDED",
      action: "CURRICULUM_SEEDED",
      targetId: course1.id,
      targetType: "course",
      details: "Published Full-Stack Engineering curriculum and Bangladeshi cohort tracks",
      ipAddress: "103.108.140.12",
    },
    {
      id: "audit-seed-2",
      actorId: mentor1Id,
      actorName: "Dr. Tariqul Islam",
      actorRole: "mentor",
      actionType: "CERTIFICATE_ISSUED",
      action: "CERTIFICATE_ISSUED",
      targetId: "cert-jeifer-fullstack",
      targetType: "certificate",
      details: "Issued verified Full-Stack & AI Engineering certificate (QBX-2026-88412-CSE) to Jeifer Gomes",
      ipAddress: "103.108.140.14",
    },
  ];
  for (const aud of auditSeeds) {
    await db.insert(schema.auditLogs).values(aud).onConflictDoNothing();
  }

  // Announcements
  const announcementSeeds = [
    {
      id: "ann-sprint-review",
      authorId: mentor1Id,
      authorName: "Dr. Tariqul Islam",
      authorRole: "mentor",
      courseId: course1.id,
      title: "Capstone Architecture Freeze & Demo Showcase Window",
      message: "Ensure your Neon PostgreSQL migrations, Drizzle schemas, and live API benchmarks are pushed before Thursday 8:00 PM BDT.",
      priority: "high",
      audience: "students",
      isPinned: true,
    },
    {
      id: "ann-office-hours",
      authorId: mentor2.id,
      authorName: "Eng. Mahbubur Rahman",
      authorRole: "mentor",
      courseId: course2.id,
      title: "DSA Dynamic Programming & Graph Optimization Clinic",
      message: "Live whiteboard walkthrough covering Dijkstra, Union-Find, and latency profiling for Bangladeshi FinTech interview problems.",
      priority: "normal",
      audience: "students",
      isPinned: false,
    },
  ];
  for (const ann of announcementSeeds) {
    await db.insert(schema.announcements).values(ann).onConflictDoNothing();
  }

  // Office Hour Sessions (future dates relative to runtime)
  const nowMs = Date.now();
  const ohSeeds = [
    {
      id: "oh-jeifer-arch",
      mentorId: mentor1Id,
      mentorName: "Dr. Tariqul Islam",
      title: "1:1 Capstone Architecture & Drizzle Schema Review",
      description: "Reviewing relational foreign keys, query indexing, and Edge deployment latency.",
      topic: "System Architecture",
      startTime: new Date(nowMs + 24 * 3600 * 1000),
      endTime: new Date(nowMs + 24 * 3600 * 1000 + 45 * 60 * 1000),
      meetingUrl: "https://meet.qbitx.edu/tariqul-arch",
      maxSeats: 1,
      status: "booked",
      bookedByStudentId: student1Id,
      bookedByStudentName: "Jeifer Gomes",
    },
    {
      id: "oh-dsa-clinic",
      mentorId: mentor1Id,
      mentorName: "Dr. Tariqul Islam",
      title: "Open Office Hours: Next.js 16 Server Actions & Auth",
      description: "Drop in for debugging session guards, Zod schemas, or Vitest integration specs.",
      topic: "Full-Stack Debugging",
      startTime: new Date(nowMs + 48 * 3600 * 1000),
      endTime: new Date(nowMs + 48 * 3600 * 1000 + 60 * 60 * 1000),
      meetingUrl: "https://meet.qbitx.edu/nextjs-clinic",
      maxSeats: 3,
      status: "available",
    },
    {
      id: "oh-cloud-review",
      mentorId: mentor3.id,
      mentorName: "Nusrat Jahan",
      title: "bKash Webhook Idempotency & Distributed Locking Lab",
      description: "Hands-on walkthrough of webhook HMAC verification and dead-letter queues.",
      topic: "Cloud & FinTech",
      startTime: new Date(nowMs + 72 * 3600 * 1000),
      endTime: new Date(nowMs + 72 * 3600 * 1000 + 45 * 60 * 1000),
      meetingUrl: "https://meet.qbitx.edu/nusrat-cloud",
      maxSeats: 2,
      status: "available",
    },
  ];
  for (const oh of ohSeeds) {
    await db.insert(schema.officeHourSessions).values(oh).onConflictDoNothing();
  }

  // Direct Messages between Mentors & Students
  const dmSeeds = [
    {
      id: "dm-seed-1",
      threadId: `${mentor1Id}::${student1Id}`,
      senderId: mentor1Id,
      senderName: "Dr. Tariqul Islam",
      senderRole: "mentor",
      recipientId: student1Id,
      recipientName: "Jeifer Gomes",
      content: "Assalamu Alaikum Jeifer — great work on your Drizzle ORM migration PR. Let's review the vector retrieval latency benchmark in tomorrow's 1:1.",
      isRead: true,
    },
    {
      id: "dm-seed-2",
      threadId: `${mentor1Id}::${student1Id}`,
      senderId: student1Id,
      senderName: "Jeifer Gomes",
      senderRole: "student",
      recipientId: mentor1Id,
      recipientName: "Dr. Tariqul Islam",
      content: "Thank you Sir! I added composite indexing on lesson_progress and brought p95 down under 18ms. Ready for tomorrow's review.",
      isRead: false,
    },
    {
      id: "dm-seed-3",
      threadId: `${mentor1Id}::usr-student-anika`,
      senderId: "usr-student-anika",
      senderName: "Anika Tabassum",
      senderRole: "student",
      recipientId: mentor1Id,
      recipientName: "Dr. Tariqul Islam",
      content: "Dr. Islam, could you check if Team Meghna AI's bKash sandbox webhook test suite meets the Sprint 2 rubric?",
      isRead: false,
    },
  ];
  for (const dm of dmSeeds) {
    await db.insert(schema.directMessages).values(dm).onConflictDoNothing();
  }

  // Certificates (issued & pending approval)
  for (const uId of [student1Id, jeiferId]) {
    const suffix = uId === student1Id ? "main" : "direct";
    const code1 = uId === student1Id ? "QBX-2026-88412-CSE" : "QBX-2026-88412-JFR";
    const code2 = uId === student1Id ? "QBX-2026-91045-DSA" : "QBX-2026-91045-JFR";
    await db
      .insert(schema.certificates)
      .values({
        id: `cert-${suffix}-1`,
        verificationCode: code1,
        studentId: uId,
        studentName: "Jeifer Gomes",
        courseId: course1.id,
        title: "Full-Stack Web & Generative AI Engineering",
        category: "Track Verification",
        grade: "Distinction (96%)",
        skillsVerified: ["Next.js 16", "TypeScript", "Drizzle ORM", "Gemini AI"],
        issuerId: mentor1Id,
        issuerName: "Dr. Tariqul Islam",
        status: "issued",
        issuedAt: new Date(nowMs - 5 * 24 * 3600 * 1000),
      })
      .onConflictDoNothing();

    await db
      .insert(schema.certificates)
      .values({
        id: `cert-${suffix}-2`,
        verificationCode: code2,
        studentId: uId,
        studentName: "Jeifer Gomes",
        courseId: course2.id,
        title: "Data Structures, Algorithms & System Design",
        category: "Core CS Distinction",
        grade: "Honors (94%)",
        skillsVerified: ["Dynamic Programming", "Graphs", "System Design", "C++ / TS"],
        issuerId: mentor2.id,
        issuerName: "Eng. Mahbubur Rahman",
        status: "issued",
        issuedAt: new Date(nowMs - 2 * 24 * 3600 * 1000),
      })
      .onConflictDoNothing();
  }
  await db
    .insert(schema.certificates)
    .values({
      id: "cert-pending-anika",
      verificationCode: "QBX-2026-93011-AI",
      studentId: "usr-student-anika",
      studentName: "Anika Tabassum",
      courseId: course4.id,
      title: "Machine Learning & Bengali NLP Foundations",
      category: "AI Track Completion",
      grade: "Distinction (93%)",
      skillsVerified: ["PyTorch", "Bengali Tokenization", "RAG Pipelines"],
      issuerId: mentor1Id,
      issuerName: "Dr. Tariqul Islam",
      status: "pending",
    })
    .onConflictDoNothing();

  // Capstone Teams
  const teamSeeds = [
    {
      id: "team-padma-mesh",
      name: "Team Padma Mesh",
      projectTitle: "Dhaka Metro Live Transit & Fare Routing Engine",
      mentorId: mentor1Id,
      cohort: "QbitX-2026-Dhaka",
      members: [
        { userId: student1Id, name: "Jeifer Gomes", role: "Systems Lead" },
        { userId: "usr-student-anika", name: "Anika Tabassum", role: "AI & Routing" },
      ],
      progressPercent: 86,
      sprintStage: "Production Hardening",
      status: "on_track",
      repoUrl: "https://github.com/jeifer-gomes/padma-transit-mesh",
      mentorFeedback: "Strong Postgres indexing and clean GTFS spatial route caching.",
    },
    {
      id: "team-meghna-fintech",
      name: "Team Meghna FinTech",
      projectTitle: "bKash / Nagad Micro-Merchant Ledger & Fraud Guard",
      mentorId: mentor1Id,
      cohort: "QbitX-2026-Dhaka",
      members: [
        { userId: "usr-student-nafis", name: "Nafis Fuad", role: "Backend Engineer" },
        { userId: "usr-student-sumaiya", name: "Sumaiya Rahman", role: "ML Risk Analyst" },
      ],
      progressPercent: 54,
      sprintStage: "Webhook Idempotency",
      status: "at_risk",
      repoUrl: "https://github.com/nafis-fuad/meghna-ledger",
      mentorFeedback: "Need load test results for concurrent webhook replay scenarios.",
    },
  ];
  for (const t of teamSeeds) {
    await db.insert(schema.capstoneTeams).values(t).onConflictDoNothing();
  }

  // Student Interventions
  const interventionSeeds = [
    {
      id: "int-nafis-1",
      studentId: "usr-student-nafis",
      studentName: "Nafis Fuad",
      mentorId: mentor1Id,
      riskLevel: "medium",
      reason: "5 days since last lesson telemetry; Sprint 2 webhook test pending",
      actionTaken: "Scheduled 15-min check-in clinic invite",
      status: "sent",
    },
    {
      id: "int-sumaiya-1",
      studentId: "usr-student-sumaiya",
      studentName: "Sumaiya Rahman",
      mentorId: mentor3.id,
      riskLevel: "low",
      reason: "Optional milestone clarification requested on anomaly scoring threshold",
      actionTaken: "Shared reference notebook and rubric guidelines",
      status: "acknowledged",
    },
  ];
  for (const iv of interventionSeeds) {
    await db.insert(schema.studentInterventions).values(iv).onConflictDoNothing();
  }

  // GitHub Connection, Career Goals, Skills, Internships & Support Tickets for Jeifer Gomes
  for (const uId of [student1Id, jeiferId]) {
    await db
      .insert(schema.githubConnections)
      .values({
        id: `gh-${uId}`,
        userId: uId,
        githubUsername: "jeifer-gomes",
        avatarUrl: "https://avatars.githubusercontent.com/u/9919?v=4",
        profileUrl: "https://github.com/jeifer-gomes",
        bio: "CSE Senior at NDUB Bangladesh • Building Full-Stack Next.js & Bengali NLP systems",
        publicRepos: 18,
        followers: 64,
        totalStars: 142,
        topLanguages: [
          { name: "TypeScript", count: 8, percentage: 48 },
          { name: "Python", count: 5, percentage: 29 },
          { name: "Go", count: 3, percentage: 15 },
          { name: "SQL", count: 2, percentage: 8 },
        ],
        cachedRepos: [
          {
            id: "repo-gh-1",
            name: "padma-transit-mesh",
            fullName: "jeifer-gomes/padma-transit-mesh",
            description: "Real-time Dhaka MRT Line-6 & Bus rapid transit route optimizer built with Next.js & PostGIS",
            htmlUrl: "https://github.com/jeifer-gomes/padma-transit-mesh",
            language: "TypeScript",
            stars: 58,
            forks: 12,
            updatedAt: new Date(nowMs - 86400 * 1000).toISOString(),
            topics: ["nextjs", "postgresql", "dhaka-transit"],
          },
          {
            id: "repo-gh-2",
            name: "bengali-rag-engine",
            fullName: "jeifer-gomes/bengali-rag-engine",
            description: "Semantic retrieval & citation-grounded LLM QA system for Bengali technical documentation",
            htmlUrl: "https://github.com/jeifer-gomes/bengali-rag-engine",
            language: "Python",
            stars: 49,
            forks: 9,
            updatedAt: new Date(nowMs - 3 * 86400 * 1000).toISOString(),
            topics: ["nlp", "bengali", "gemini-ai"],
          },
          {
            id: "repo-gh-3",
            name: "bkash-idempotent-gateway",
            fullName: "jeifer-gomes/bkash-idempotent-gateway",
            description: "High-concurrency payment webhook verifier with PostgreSQL advisory locks and HMAC guards",
            htmlUrl: "https://github.com/jeifer-gomes/bkash-idempotent-gateway",
            language: "Go",
            stars: 35,
            forks: 6,
            updatedAt: new Date(nowMs - 5 * 86400 * 1000).toISOString(),
            topics: ["fintech", "microservices", "golang"],
          },
        ],
        importedRepoIds: ["repo-gh-1"],
      })
      .onConflictDoNothing();

    const goals = [
      { id: `cg-${uId}-1`, userId: uId, trackId: "fullstack-ai", targetRole: "Senior Full-Stack & AI Engineer", milestoneTitle: "Master Next.js 16 App Router & Server Persistence", category: "Full-Stack", status: "completed", progressPercent: 100, targetDate: "2026-05-15", orderIndex: 1 },
      { id: `cg-${uId}-2`, userId: uId, trackId: "fullstack-ai", targetRole: "Senior Full-Stack & AI Engineer", milestoneTitle: "Deploy Production Multi-Provider LLM + RAG Pipeline", category: "Applied AI", status: "completed", progressPercent: 100, targetDate: "2026-06-01", orderIndex: 2 },
      { id: `cg-${uId}-3`, userId: uId, trackId: "fullstack-ai", targetRole: "Senior Full-Stack & AI Engineer", milestoneTitle: "Complete Distributed Payment Webhook Capstone", category: "Cloud Systems", status: "in_progress", progressPercent: 78, targetDate: "2026-06-20", orderIndex: 3 },
      { id: `cg-${uId}-4`, userId: uId, trackId: "fullstack-ai", targetRole: "Senior Full-Stack & AI Engineer", milestoneTitle: "Pass 3 Mock System Design & DSA Interviews", category: "Interview Prep", status: "not_started", progressPercent: 25, targetDate: "2026-07-05", orderIndex: 4 },
    ];
    for (const g of goals) {
      await db.insert(schema.careerGoals).values(g).onConflictDoNothing();
    }

    const skills = [
      { id: `sk-${uId}-1`, userId: uId, skillName: "TypeScript & Next.js 16", category: "Frontend & Full-Stack", score: 94, targetScore: 95, endorsedBy: "Dr. Tariqul Islam", verifiedSource: "Verified Capstone & Quiz", verificationStatus: "mentor_endorsed", evidenceSummary: "Endorsed after AI Code Reviewer capstone architecture review (96/100)", lastVerifiedAt: new Date(nowMs - 2 * 86400 * 1000) },
      { id: `sk-${uId}-2`, userId: uId, skillName: "PostgreSQL & Drizzle ORM", category: "Data Engineering", score: 91, targetScore: 92, endorsedBy: "Dr. Tariqul Islam", verifiedSource: "Schema Architecture Audit", verificationStatus: "project_verified", evidenceSummary: "Passed ACID double-entry ledger schema verification on bKash simulator", lastVerifiedAt: new Date(nowMs - 4 * 86400 * 1000) },
      { id: `sk-${uId}-3`, userId: uId, skillName: "Algorithms & System Design", category: "Computer Science", score: 88, targetScore: 95, endorsedBy: "Eng. Mahbubur Rahman", verifiedSource: "DSA Lab #4 (95%)", verificationStatus: "quiz_verified", evidenceSummary: "Scored 95% on Timed Graph & Shortest-Path Assessment", lastVerifiedAt: new Date(nowMs - 6 * 86400 * 1000) },
      { id: `sk-${uId}-4`, userId: uId, skillName: "LLM Orchestration & RAG", category: "Applied AI", score: 86, targetScore: 92, endorsedBy: "QbitX AI Evaluator", verifiedSource: "Project Review", verificationStatus: "project_verified", evidenceSummary: "Shipped Gemini AST review pipeline in Autonomous AI Code Reviewer", lastVerifiedAt: new Date(nowMs - 3 * 86400 * 1000) },
      { id: `sk-${uId}-5`, userId: uId, skillName: "Cloud Microservices & Security", category: "Cloud Systems", score: 84, targetScore: 90, endorsedBy: "Nusrat Jahan", verifiedSource: "Webhook Lab (92%)", verificationStatus: "self_assessed", evidenceSummary: "Practicing HMAC replay defense and horizontal Docker worker scaling", lastVerifiedAt: null },
    ];
    for (const sk of skills) {
      await db
        .insert(schema.skillAssessments)
        .values(sk)
        .onConflictDoUpdate({
          target: schema.skillAssessments.id,
          set: {
            verificationStatus: sk.verificationStatus,
            evidenceSummary: sk.evidenceSummary,
            lastVerifiedAt: sk.lastVerifiedAt,
            endorsedBy: sk.endorsedBy,
          },
        });
    }

    const internships = [
      { id: `intapp-${uId}-1`, userId: uId, company: "Pathao Engineering", roleTitle: "Software Engineer Intern (Backend & Distributed Systems)", location: "Dhaka (Hybrid)", compensation: "৳35,000 / mo", status: "interviewing", matchScore: 94, notes: "Technical round scheduled after strong system design score", jobUrl: "https://pathao.com/careers" },
      { id: `intapp-${uId}-2`, userId: uId, company: "ShopUp Tech", roleTitle: "Junior Full-Stack Engineer (Next.js / Go)", location: "Dhaka / Remote", compensation: "৳40,000 / mo", status: "applied", matchScore: 91, notes: "Submitted QbitX verified portfolio & LaTeX CV", jobUrl: "https://shopup.org/careers" },
      { id: `intapp-${uId}-3`, userId: uId, company: "Chaldal Engineering", roleTitle: "AI & Search Platform Intern", location: "Dhaka (Banani)", compensation: "৳32,000 / mo", status: "saved", matchScore: 89, notes: "Match powered by Bengali NLP & RAG project", jobUrl: "https://chaldal.tech" },
    ];
    for (const app of internships) {
      await db.insert(schema.internshipApplications).values(app).onConflictDoNothing();
    }

    await db
      .insert(schema.supportTickets)
      .values({
        id: `tkt-${uId}-1`,
        userId: uId,
        userName: "Jeifer Gomes",
        subject: "Drizzle migration verification for Capstone Team Padma",
        category: "Mentorship Session",
        priority: "normal",
        description: "Requested quick review of multi-tenant foreign keys before production freeze.",
        preferredSlot: "Tomorrow 4:00 PM BDT",
        status: "in_progress",
        assignedToId: mentor1Id,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.notifications)
      .values({
        id: `notif-${uId}-welcome`,
        userId: uId,
        title: "Certificate Issued: Full-Stack Web & AI Engineering",
        message: "Verification code QBX-2026-88412-CSE is active on /verify-certificate and added to your LaTeX CV.",
        type: "success",
        linkUrl: "/student/certificates",
      })
      .onConflictDoNothing();
  }

  // Automation Rules, Jobs & Logs
  const ruleSeeds = [
    { id: "rule-lesson-xp", name: "Lesson Completion XP & Streak Boost", description: "Awards +25 XP and updates learner progress telemetry upon completing any lesson.", eventType: "lesson.completed", conditionLabel: "Lesson marked completed", actionLabel: "Award +25 XP & Log Event", isEnabled: true, runCount: 14 },
    { id: "rule-quiz-cert", name: "Assessment Mastery Notification", description: "Triggers congratulatory notice and skill score bump when an assessment score >= 85%.", eventType: "assessment.passed", conditionLabel: "score >= 85%", actionLabel: "Send Badge Notification + Skill Endorsement", isEnabled: true, runCount: 8 },
    { id: "rule-proj-portfolio", name: "Capstone Approval Portfolio Sync", description: "Creates a verified portfolio highlight and queues mentor certificate eligibility on approval.", eventType: "project.approved", conditionLabel: "decision == 'approved'", actionLabel: "Notify Student + Queue Certificate Review", isEnabled: true, runCount: 5 },
    { id: "rule-inactivity-alert", name: "Early Intervention Risk Escalation", description: "Alerts mentors and records an auditable check-in job when inactivity threshold is triggered.", eventType: "student.inactive", conditionLabel: "inactivityDays >= 5", actionLabel: "Create Mentor Intervention & Student Nudge", isEnabled: true, runCount: 3 },
  ];
  for (const r of ruleSeeds) {
    await db.insert(schema.automationRules).values(r).onConflictDoNothing();
  }

  await db
    .insert(schema.automationJobs)
    .values({
      id: "job-seed-1",
      ruleId: "rule-proj-portfolio",
      ruleName: "Capstone Approval Portfolio Sync",
      eventType: "project.approved",
      targetUserId: student1Id,
      targetType: "certificate",
      targetId: "cert-main-1",
      status: "completed",
      payload: { score: 96, courseId: course1.id },
      resultSummary: "Verified certificate QBX-2026-88412-CSE synced to student profile & CV",
      attempts: 1,
      executedAt: new Date(nowMs - 3600 * 1000),
    })
    .onConflictDoNothing();

  await db
    .insert(schema.automationLogs)
    .values({
      id: "alog-seed-1",
      jobId: "job-seed-1",
      eventType: "project.approved",
      actorId: mentor1Id,
      action: "WORKFLOW_EXECUTED",
      status: "success",
      details: "Synced verified capstone distinction for Jeifer Gomes (QBX-2026-88412-CSE).",
    })
    .onConflictDoNothing();

  // 12. Seed Community Guilds, Posts, Family Check-ins, Mock Interviews, Resumes & Media Assets
  const guildSeeds = [
    {
      id: "gld-ai-ml",
      slug: "ai-ml-guild",
      name: "AI & Machine Learning Guild",
      category: "AI Guild",
      description: "Bengali NLP, RAG pipelines, LLM evaluation harnesses, and applied PyTorch workshops.",
      captainId: mentor1Id,
      captainName: "Dr. Tariqul Islam (BUET)",
      weeklyEvent: "Fridays @ 6 PM BDT — LLM Fine-Tuning & RAG Workshop",
      iconName: "Sparkles",
      gradient: "from-purple-500 to-indigo-600",
      memberCount: 342,
    },
    {
      id: "gld-web-eng",
      slug: "fullstack-web-guild",
      name: "Full-Stack Web Engineering Guild",
      category: "Web Guild",
      description: "Next.js 16 App Router, Drizzle ORM, Postgres indexing, and production edge APIs.",
      captainId: mentor2.id,
      captainName: "Eng. Mahbubur Rahman",
      weeklyEvent: "Wednesdays @ 7 PM BDT — Next.js & Server Components Clinic",
      iconName: "Globe",
      gradient: "from-sky-500 to-cyan-600",
      memberCount: 512,
    },
    {
      id: "gld-cyber-sec",
      slug: "cybersecurity-systems-guild",
      name: "Cybersecurity & Systems Guild",
      category: "Cyber Guild",
      description: "RBAC auditing, OWASP Top 10, cryptographic auth tokens, and CTF labs.",
      captainId: mentor3.id,
      captainName: "Nusrat Jahan",
      weeklyEvent: "Saturdays @ 4 PM BDT — AppSec & CTF Practice",
      iconName: "ShieldCheck",
      gradient: "from-emerald-500 to-teal-600",
      memberCount: 218,
    },
    {
      id: "gld-cp-dsa",
      slug: "competitive-programming-guild",
      name: "Competitive Programming & DSA Guild",
      category: "CP Guild",
      description: "Graph optimization, dynamic programming, and technical interview mastery.",
      captainId: mentor2.id,
      captainName: "Eng. Mahbubur Rahman",
      weeklyEvent: "Mondays @ 8 PM BDT — Codeforces & System Design",
      iconName: "Code2",
      gradient: "from-indigo-600 to-purple-700",
      memberCount: 410,
    },
  ];
  for (const g of guildSeeds) {
    await db.insert(schema.guilds).values(g).onConflictDoNothing();
  }

  for (const uId of [student1Id, jeiferId]) {
    await db
      .insert(schema.guildMembers)
      .values([
        { id: `gm-${uId}-ai`, guildId: "gld-ai-ml", userId: uId, role: "member" },
        { id: `gm-${uId}-web`, guildId: "gld-web-eng", userId: uId, role: "member" },
      ])
      .onConflictDoNothing();

    await db
      .insert(schema.resumeProfiles)
      .values({
        id: `resprof-${uId}`,
        userId: uId,
        template: "software_engineer",
        headline: "CSE Senior & Full-Stack AI Systems Builder",
        summary:
          "CSE undergraduate at Notre Dame University Bangladesh (NDUB) shipping production Next.js 16, Drizzle PostgreSQL, and Bengali NLP applications.",
        experienceJson: [
          {
            id: "exp-1",
            role: "Lead Full-Stack Developer (Capstone)",
            company: "Team Padma Mesh — QbitX Cohort",
            period: "2026 - Present",
            highlights: "Architected multi-tenant Postgres route caching and AI-assisted code evaluation workflows.",
          },
        ],
        educationJson: [
          {
            id: "edu-1",
            degree: "B.Sc. in Computer Science & Engineering",
            institution: "Notre Dame University Bangladesh (NDUB)",
            period: "2022 - 2026 (Expected)",
            gpa: "3.92 / 4.00",
          },
        ],
      })
      .onConflictDoNothing();

    await db
      .insert(schema.mockInterviews)
      .values({
        id: `miv-${uId}-1`,
        userId: uId,
        roleTrack: "Full-Stack",
        promptText: "How would you design idempotent webhook processing and rate limiting for a high-concurrency API in Next.js + PostgreSQL?",
        answerText: "Use an idempotency key column with a unique constraint inside a database transaction, pair with sliding-window rate limiting keyed by verified user/IP, and queue async follow-up tasks safely.",
        score: 91,
        strengths: ["Transaction-safe idempotency design", "Clear understanding of unique constraints & sliding-window limits"],
        improvements: ["Quantify deadlock retry backoff timing under heavy burst load"],
        feedback: "Strong production systems reasoning. Covers atomicity and API defense-in-depth cleanly.",
        modelUsed: "DemoAIProvider (Technical Interview Rubric)",
      })
      .onConflictDoNothing();
  }

  await db
    .insert(schema.guildPosts)
    .values([
      {
        id: "gpost-1",
        guildId: "gld-web-eng",
        authorId: student1Id,
        authorName: "Jeifer Gomes",
        authorRole: "student",
        title: "Benchmarked Drizzle composite index on lesson_progress — 14ms -> 2ms",
        content: "Adding a unique index on (user_id, lesson_id) dropped lookup latency significantly in our cohort project. Happy to share the EXPLAIN output!",
        replyCount: 1,
      },
      {
        id: "gpost-2",
        guildId: "gld-ai-ml",
        authorId: mentor1Id,
        authorName: "Dr. Tariqul Islam",
        authorRole: "mentor",
        title: "Friday RAG Clinic: Evaluating retrieval precision on Bengali docs",
        content: "Bring your chunking experiments for our live walkthrough this Friday at 6 PM BDT.",
        replyCount: 0,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.guildReplies)
    .values({
      id: "grep-1",
      postId: "gpost-1",
      authorId: "usr-student-anika",
      authorName: "Anika Tabassum",
      content: "Awesome speedup! Did you test connection pooling overhead on cold starts as well?",
    })
    .onConflictDoNothing();

  await db
    .insert(schema.familyCheckins)
    .values([
      {
        id: "fchk-1",
        userId: "usr-student-anika",
        userName: "Anika Tabassum",
        track: "Full-Stack Web & AI Engineering",
        message: "Finished Module 2 Drizzle schema migrations and starting the vector search quiz tonight.",
        mood: "energized",
      },
      {
        id: "fchk-2",
        userId: student1Id,
        userName: "Jeifer Gomes",
        track: "Full-Stack Web & AI Engineering",
        message: "Shipping bKash idempotent webhook integration tests before Thursday review.",
        mood: "focused",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.uploadedAssets)
    .values([
      {
        id: "asset-starter-nextjs",
        uploaderId: mentor1Id,
        fileName: "nextjs-drizzle-architecture.pdf",
        originalName: "NextJS_16_Drizzle_Architecture_Guide.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1245184,
        url: "/docs",
        category: "Architecture Guides",
        courseId: course1.id,
      },
      {
        id: "asset-cover-banner",
        uploaderId: mentor1Id,
        fileName: "qbitx-cohort-banner.png",
        originalName: "QbitX_Bangladesh_Cohort_Cover.png",
        mimeType: "image/png",
        sizeBytes: 342016,
        url: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=800",
        category: "Course Covers",
        courseId: course1.id,
      },
    ])
    .onConflictDoNothing();

  // 12. Seed Commercial Subscription Plans & Demo Invoices (Phase 4)
  const planSeeds: Array<typeof schema.subscriptionPlans.$inferInsert> = [
    {
      id: "plan-free",
      slug: "free",
      name: "Free Starter",
      tagline: "Everything you need to kickstart your software engineering journey.",
      priceCents: 0,
      currency: "usd",
      interval: "month",
      features: [
        "Access to foundational projects & guilds",
        "25 AI Mentor messages per day",
        "50 AI Mock Interviews per month",
        "Public portfolio & LaTeX CV generator",
      ],
      entitlements: {
        aiMessagesPerDay: 25,
        mockInterviewsPerMonth: 50,
        maxTeamSeats: 3,
        premiumTracks: false,
        latexCvExport: true,
        codeReviewUnlimited: false,
      },
      stripePriceId: null,
      isActive: true,
      sortOrder: 0,
    },
    {
      id: "plan-pro",
      slug: "pro",
      name: "QbitX Pro",
      tagline: "Advanced AI mentorship, unlimited interviews, and capstone code reviews.",
      priceCents: 2900,
      currency: "usd",
      interval: "month",
      features: [
        "All Free features included",
        "500 AI Mentor & Debugging messages/day",
        "200 AI Mock Interviews & resume scoring/mo",
        "Premium System Design & Microservices tracks",
        "Unlimited sandboxed AI Code Reviews",
      ],
      entitlements: {
        aiMessagesPerDay: 500,
        mockInterviewsPerMonth: 200,
        maxTeamSeats: 15,
        premiumTracks: true,
        latexCvExport: true,
        codeReviewUnlimited: true,
      },
      stripePriceId: process.env.STRIPE_PRICE_ID_PRO || null,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: "plan-institution",
      slug: "institution",
      name: "University & Guild",
      tagline: "Custom cohort plans for universities, labs, and engineering bootcamps.",
      priceCents: 19900,
      currency: "usd",
      interval: "month",
      features: [
        "All Pro features across up to 500 seats",
        "Custom organization tracks & cohort supervision",
        "Dedicated analytics, audit logs & PASS intervention center",
        "White-labeled portfolio verification",
      ],
      entitlements: {
        aiMessagesPerDay: 5000,
        mockInterviewsPerMonth: 1000,
        maxTeamSeats: 500,
        premiumTracks: true,
        latexCvExport: true,
        codeReviewUnlimited: true,
      },
      stripePriceId: process.env.STRIPE_PRICE_ID_INSTITUTION || null,
      isActive: true,
      sortOrder: 2,
    },
  ];
  for (const plan of planSeeds) {
    await db
      .insert(schema.subscriptionPlans)
      .values(plan)
      .onConflictDoUpdate({
        target: schema.subscriptionPlans.id,
        set: {
          features: plan.features,
          entitlements: plan.entitlements,
          tagline: plan.tagline,
        },
      });
  }

  const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db
    .insert(schema.userSubscriptions)
    .values([
      {
        id: "sub-jeifer-pro",
        userId: jeiferId,
        planId: "plan-pro",
        planSlug: "pro",
        status: "active",
        provider: "demo",
        currentPeriodStart: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      },
      {
        id: "sub-ndub-inst",
        userId: mentor1Id,
        planId: "plan-institution",
        planSlug: "institution",
        status: "active",
        provider: "demo",
        currentPeriodStart: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.billingInvoices)
    .values([
      {
        id: "inv-jeifer-2026-12",
        invoiceNumber: "QBX-2026-1201",
        userId: jeiferId,
        subscriptionId: "sub-jeifer-pro",
        planSlug: "pro",
        amountCents: 2900,
        currency: "usd",
        status: "paid",
        provider: "demo",
        description: "QbitX Pro — Monthly Engineering Mentorship Subscription",
        issuedAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        paidAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
      },
      {
        id: "inv-mentor-inst-2026-12",
        invoiceNumber: "QBX-2026-1202",
        userId: mentor1Id,
        subscriptionId: "sub-ndub-inst",
        planSlug: "institution",
        amountCents: 19900,
        currency: "usd",
        status: "paid",
        provider: "demo",
        description: "University & Guild — Partner Cohort Seat License",
        issuedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        paidAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.cronRuns)
    .values({
      id: "cron-run-seed-1",
      jobName: "platform-maintenance",
      triggerSource: "seed",
      status: "completed",
      processedJobs: 2,
      interventionsCreated: 0,
      remindersSent: 1,
      tokensPruned: 0,
      summary: "Seeded initial maintenance cycle: 2 jobs processed, 1 office hour reminder checked.",
      details: { seeded: true },
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      finishedAt: new Date(Date.now() - 3 * 60 * 60 * 1000 + 420),
    })
    .onConflictDoNothing();

  // v1.7.0 Career Role Blueprints, Student Milestone Progress & Collaborative Squads
  const blueprints = [
    {
      id: "bp-fullstack-eng",
      slug: "fullstack-engineer",
      title: "Full-Stack Software Engineer",
      description: "Design end-to-end TypeScript web apps with Next.js App Router, Drizzle ORM, PostgreSQL, and production REST/SSE APIs.",
      trackSlug: "web-ai-engineering",
      requiredSkills: [
        { name: "TypeScript & Next.js 16", category: "Frontend & Full-Stack", targetScore: 90, courseId: "crs-ai-web-eng", projectId: "proj-ai-code-reviewer" },
        { name: "PostgreSQL & Drizzle ORM", category: "Data Engineering", targetScore: 88, courseId: "crs-ai-web-eng", projectId: "proj-bkash-ledger" },
        { name: "Algorithms & System Design", category: "Computer Science", targetScore: 85, courseId: "crs-dsa-mastery", projectId: "proj-dhaka-traffic" },
        { name: "LLM Orchestration & RAG", category: "Applied AI", targetScore: 80, courseId: "crs-ai-web-eng", projectId: "proj-ai-code-reviewer" },
      ],
      academicPrerequisites: [
        { subject: "Object-Oriented Programming", industryBridge: "Clean TypeScript service interfaces, domain modeling, and dependency injection" },
        { subject: "Database Management Systems (DBMS)", industryBridge: "PostgreSQL 3NF schemas, composite indexes, and ACID transactions in Drizzle ORM" },
        { subject: "Software Engineering", industryBridge: "Automated testing pyramids, PR reviews, CI/CD pipelines, and observability" },
      ],
      recommendedCourseIds: ["crs-ai-web-eng", "crs-dsa-mastery"],
      recommendedProjectIds: ["proj-ai-code-reviewer", "proj-bkash-ledger"],
      isActive: true,
    },
    {
      id: "bp-backend-sys",
      slug: "backend-systems-engineer",
      title: "Backend Systems Engineer",
      description: "Architect resilient APIs, distributed caches, idempotent fintech ledgers, and high-concurrency relational databases.",
      trackSlug: "cloud-systems",
      requiredSkills: [
        { name: "PostgreSQL & Drizzle ORM", category: "Data Engineering", targetScore: 92, courseId: "crs-cloud-backend", projectId: "proj-bkash-ledger" },
        { name: "Cloud Microservices & Security", category: "Cloud Systems", targetScore: 90, courseId: "crs-cloud-backend", projectId: "proj-bkash-ledger" },
        { name: "Algorithms & System Design", category: "Computer Science", targetScore: 90, courseId: "crs-dsa-mastery", projectId: "proj-distributed-kv-cache" },
        { name: "Concurrency & Distributed Systems", category: "Cloud Systems", targetScore: 85, courseId: "crs-cloud-backend", projectId: "proj-distributed-kv-cache" },
      ],
      academicPrerequisites: [
        { subject: "Operating Systems", industryBridge: "Worker processes, thread pools, memory pressure, and Docker container scheduling" },
        { subject: "Computer Networks", industryBridge: "HTTP/2, SSE streams, rate limiting, TLS termination, and webhook HMAC verification" },
        { subject: "Database Management Systems (DBMS)", industryBridge: "Row-level locking, MVCC isolation levels, and query plan tuning" },
      ],
      recommendedCourseIds: ["crs-cloud-backend", "crs-dsa-mastery"],
      recommendedProjectIds: ["proj-bkash-ledger", "proj-distributed-kv-cache"],
      isActive: true,
    },
    {
      id: "bp-ai-ml-eng",
      slug: "ai-ml-engineer",
      title: "AI & ML Engineer",
      description: "Build production LLM workflows, structured RAG pipelines, NLP tokenizers, and intelligent evaluation harnesses.",
      trackSlug: "web-ai-engineering",
      requiredSkills: [
        { name: "LLM Orchestration & RAG", category: "Applied AI", targetScore: 92, courseId: "crs-bengali-nlp", projectId: "proj-bangla-ocr" },
        { name: "Python & NLP Engineering", category: "Applied AI", targetScore: 88, courseId: "crs-bengali-nlp", projectId: "proj-bangla-ocr" },
        { name: "Algorithms & System Design", category: "Computer Science", targetScore: 85, courseId: "crs-dsa-mastery", projectId: "proj-dhaka-traffic" },
        { name: "TypeScript & Next.js 16", category: "Frontend & Full-Stack", targetScore: 80, courseId: "crs-ai-web-eng", projectId: "proj-ai-code-reviewer" },
      ],
      academicPrerequisites: [
        { subject: "Linear Algebra & Probability", industryBridge: "Vector embeddings, cosine similarity search, and transformer attention scoring" },
        { subject: "Data Structures & Algorithms", industryBridge: "Beam search, graph traversal for GraphRAG, and tokenizer prefix trees" },
        { subject: "Artificial Intelligence", industryBridge: "Prompt evaluation rubrics, grounded context retrieval, and hallucination checks" },
      ],
      recommendedCourseIds: ["crs-bengali-nlp", "crs-ai-web-eng"],
      recommendedProjectIds: ["proj-bangla-ocr", "proj-ai-code-reviewer"],
      isActive: true,
    },
    {
      id: "bp-frontend-eng",
      slug: "frontend-engineer",
      title: "Frontend Engineer",
      description: "Craft responsive, accessible, real-time React 19 + Next.js interfaces with strong state architecture and performance discipline.",
      trackSlug: "web-ai-engineering",
      requiredSkills: [
        { name: "TypeScript & Next.js 16", category: "Frontend & Full-Stack", targetScore: 94, courseId: "crs-ai-web-eng", projectId: "proj-chaldal-inventory" },
        { name: "UI Architecture & Accessibility", category: "Frontend & Full-Stack", targetScore: 88, courseId: "crs-ai-web-eng", projectId: "proj-chaldal-inventory" },
        { name: "State Sync & Realtime UX", category: "Frontend & Full-Stack", targetScore: 86, courseId: "crs-ai-web-eng", projectId: "proj-ai-code-reviewer" },
        { name: "Algorithms & System Design", category: "Computer Science", targetScore: 80, courseId: "crs-dsa-mastery", projectId: "proj-dhaka-traffic" },
      ],
      academicPrerequisites: [
        { subject: "Human-Computer Interaction", industryBridge: "WCAG keyboard navigation, focus trapping, skeleton states, and perceived latency" },
        { subject: "Data Structures & Algorithms", industryBridge: "Tree reconciliation, graph visualization state, and search debouncing" },
      ],
      recommendedCourseIds: ["crs-ai-web-eng", "crs-dsa-mastery"],
      recommendedProjectIds: ["proj-chaldal-inventory", "proj-ai-code-reviewer"],
      isActive: true,
    },
    {
      id: "bp-devops-cloud",
      slug: "devops-cloud-engineer",
      title: "DevOps & Cloud Engineer",
      description: "Automate containerized CI/CD workflows, PostgreSQL failover parity, zero-downtime builds, and production observability.",
      trackSlug: "cloud-systems",
      requiredSkills: [
        { name: "Cloud Microservices & Security", category: "Cloud Systems", targetScore: 92, courseId: "crs-cloud-backend", projectId: "proj-bkash-ledger" },
        { name: "Docker, CI/CD & Linux", category: "Cloud Systems", targetScore: 90, courseId: "crs-cloud-backend", projectId: "proj-distributed-kv-cache" },
        { name: "PostgreSQL & Drizzle ORM", category: "Data Engineering", targetScore: 86, courseId: "crs-cloud-backend", projectId: "proj-bkash-ledger" },
        { name: "Observability & Reliability", category: "Cloud Systems", targetScore: 85, courseId: "crs-cloud-backend", projectId: "proj-distributed-kv-cache" },
      ],
      academicPrerequisites: [
        { subject: "Operating Systems", industryBridge: "Multi-stage container images, process signals, cron daemons, and filesystem mounts" },
        { subject: "Computer Networks", industryBridge: "Reverse proxies, CSP headers, rate limiting, and health probes" },
      ],
      recommendedCourseIds: ["crs-cloud-backend", "crs-dsa-mastery"],
      recommendedProjectIds: ["proj-distributed-kv-cache", "proj-bkash-ledger"],
      isActive: true,
    },
  ];
  for (const bp of blueprints) {
    await db.insert(schema.careerRoleBlueprints).values(bp).onConflictDoNothing();
  }

  for (const uId of [student1Id, jeiferId]) {
    const msProgressSeeds = [
      {
        id: `msp-${uId}-p1-1`,
        userId: uId,
        projectId: proj1.id,
        milestoneId: "ms-p1-1",
        status: "approved",
        checklistCompleted: ["Validate github.com/:owner/:repo URLs", "Create submission record in PostgreSQL with pending status"],
        prUrl: "https://github.com/jeifer-gomes/ai-code-reviewer-platform/pull/1",
        submissionNotes: "Implemented Zod GitHub regex validator and Drizzle submissions schema.",
        mentorFeedback: "Clean regex edge-case handling and indexed foreign keys.",
        reviewedBy: "Dr. Tariqul Islam",
      },
      {
        id: `msp-${uId}-p1-2`,
        userId: uId,
        projectId: proj1.id,
        milestoneId: "ms-p1-2",
        status: "approved",
        checklistCompleted: ["Define Zod schema for code review findings", "Enforce timeout and error handling"],
        prUrl: "https://github.com/jeifer-gomes/ai-code-reviewer-platform/pull/2",
        submissionNotes: "Integrated multi-provider review pipeline with AbortSignal timeout and DemoAI fallback.",
        mentorFeedback: "Verified deterministic fallback works offline too.",
        reviewedBy: "Dr. Tariqul Islam",
      },
      {
        id: `msp-${uId}-bkash-1`,
        userId: uId,
        projectId: proj3.id,
        milestoneId: "ms-bkash-1",
        status: "in_progress",
        checklistCompleted: ["Design atomic transfer transaction in PostgreSQL"],
        prUrl: "https://github.com/jeifer-gomes/bkash-ledger-simulator/pull/1",
        submissionNotes: "Transactional ledger entries in place; adding non-negative constraint test next.",
      },
    ];
    for (const msp of msProgressSeeds) {
      await db.insert(schema.studentMilestoneProgress).values(msp).onConflictDoNothing();
    }
  }

  // Link relational team members, Kanban tasks & peer reviews for seeded capstone teams
  await db
    .insert(schema.capstoneTeamMembers)
    .values([
      { id: "ctm-padma-jeifer", teamId: "team-padma-mesh", userId: student1Id, role: "Systems Lead" },
      { id: "ctm-padma-jeifer-dir", teamId: "team-padma-mesh", userId: jeiferId, role: "Systems Lead" },
      { id: "ctm-padma-anika", teamId: "team-padma-mesh", userId: "usr-student-anika", role: "AI & Routing" },
      { id: "ctm-meghna-nafis", teamId: "team-meghna-fintech", userId: "usr-student-nafis", role: "Backend Engineer" },
      { id: "ctm-meghna-sumaiya", teamId: "team-meghna-fintech", userId: "usr-student-sumaiya", role: "ML Risk Analyst" },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.capstoneTeamTasks)
    .values([
      {
        id: "ctt-padma-1",
        teamId: "team-padma-mesh",
        title: "Index GTFS Metro stop edges in PostgreSQL",
        description: "Add composite btree index for fast Dijkstra transfer adjacency lookups.",
        status: "done",
        assigneeId: jeiferId,
        assigneeName: "Jeifer Gomes",
        prUrl: "https://github.com/jeifer-gomes/padma-transit-mesh/pull/14",
        milestoneTag: "Milestone 1",
      },
      {
        id: "ctt-padma-2",
        teamId: "team-padma-mesh",
        title: "Add fare matrix API response caching",
        description: "Reduce peak-hour latency across Motijheel–Uttara station queries.",
        status: "in_review",
        assigneeId: "usr-student-anika",
        assigneeName: "Anika Tabassum",
        prUrl: "https://github.com/jeifer-gomes/padma-transit-mesh/pull/19",
        milestoneTag: "Milestone 2",
      },
      {
        id: "ctt-padma-3",
        teamId: "team-padma-mesh",
        title: "Verify SSE live congestion alerts under load",
        description: "Test reconnect backoff and stale event deduplication on mobile viewport.",
        status: "in_progress",
        assigneeId: jeiferId,
        assigneeName: "Jeifer Gomes",
        milestoneTag: "Milestone 3",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(schema.peerReviews)
    .values([
      {
        id: "pr-padma-1",
        teamId: "team-padma-mesh",
        taskId: "ctt-padma-2",
        reviewerId: jeiferId,
        reviewerName: "Jeifer Gomes",
        targetSubmissionUrl: "https://github.com/jeifer-gomes/padma-transit-mesh/pull/19",
        rating: 5,
        comment: "Great cache key normalization by station pair! Suggest adding TTL jitter to avoid synchronized cache stampedes.",
      },
      {
        id: "pr-padma-2",
        teamId: "team-padma-mesh",
        taskId: "ctt-padma-1",
        reviewerId: "usr-student-anika",
        reviewerName: "Anika Tabassum",
        targetSubmissionUrl: "https://github.com/jeifer-gomes/padma-transit-mesh/pull/14",
        rating: 5,
        comment: "Query latency dropped from 140ms to 11ms on 20k edge dataset after the composite index.",
      },
    ])
    .onConflictDoNothing();

  console.log("✅ QbitX database seed completed successfully!");
}

if (process.argv[1]?.endsWith("seed/index.ts") || process.argv[1]?.endsWith("seed/index.js")) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Seed failed:", err);
      process.exit(1);
    });
}
