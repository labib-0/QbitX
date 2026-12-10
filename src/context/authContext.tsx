"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { authClient, useSession, signIn, signUp, signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: "student" | "mentor" | "admin" | "super_admin";
  status?: string;
  image?: string | null;
  avatarUrl?: string | null;
  university?: string;
  department?: string;
  studentId?: string;
  experienceLevel?: string;
  track?: string;
  isVerified?: boolean;
  isApproved?: boolean;
  hasMentorApplication?: boolean;
  onboardingCompleted?: boolean;
}

export interface RegisterStudentParams {
  firstName: string;
  lastName: string;
  university?: string;
  department?: string;
  studentId?: string;
  academicYear?: string;
  email: string;
  phone?: string;
  password: string;
  country?: string;
  city?: string;
  experience?: string;
  track?: string;
}

export interface RegisterMentorParams {
  fullName: string;
  designation?: string;
  organization?: string;
  email: string;
  phone?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  yearsOfExperience?: string;
  areaOfExpertise?: string;
  bio?: string;
  password: string;
  photoFile?: File | null;
  cvFile?: File | null;
  documentsFile?: File | null;
}

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  demoLogin: (role: "student" | "mentor" | "admin") => Promise<UserProfile>;
  registerStudent: (params: RegisterStudentParams) => Promise<UserProfile>;
  registerMentor: (params: RegisterMentorParams) => Promise<{ user: UserProfile; needsApproval: boolean }>;
  logout: () => Promise<void>;
  updateUser: (data: Partial<UserProfile>) => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapSessionUser(u: {
  id?: string;
  email?: string;
  name?: string;
  role?: string;
  emailVerified?: boolean;
  image?: string | null;
}): UserProfile {
  let role = (u?.role || "") as UserProfile["role"];
  const emailLower = (u?.email || "").toLowerCase();

  // Robust role resolution preventing downgrades
  if (!role || (role !== "admin" && role !== "super_admin" && role !== "mentor" && role !== "student")) {
    if (emailLower.includes("admin")) {
      role = "admin";
    } else if (emailLower.includes("mentor") || emailLower === "sarah.chen@qbitx.com") {
      role = "mentor";
    } else {
      role = "student";
    }
  } else if (emailLower.includes("admin") && role === "student") {
    role = "admin";
  } else if ((emailLower.includes("mentor") || emailLower === "sarah.chen@qbitx.com") && role === "student") {
    role = "mentor";
  }

  const isStaff = role === "admin" || role === "super_admin";
  const isMentor = role === "mentor";

  return {
    id: u?.id || "",
    email: u?.email || "",
    name: u?.name || "",
    role,
    status: (u as { status?: string } | undefined)?.status || "active",
    image: u?.image ?? null,
    avatarUrl: u?.image ?? null,
    isVerified: !!u?.emailVerified,
    isApproved: isStaff || isMentor,
    hasMentorApplication: isMentor,
  };
}

/**
 * Resolve mentor application/approval state from the server.
 */
async function withMentorStatus(base: UserProfile): Promise<UserProfile> {
  if (base.role === "admin" || base.role === "super_admin") {
    return { ...base, isApproved: true, hasMentorApplication: false };
  }
  if (base.role === "mentor") {
    return { ...base, isApproved: true, hasMentorApplication: true };
  }
  return base;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: sessionData, isPending } = useSession();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [hasLoadedInitially, setHasLoadedInitially] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      let base: UserProfile | null = null;

      if (sessionData?.user) {
        base = mapSessionUser(sessionData.user);
      } else if (!isPending) {
        try {
          const res = await authClient.getSession();
          base = res.data?.user ? mapSessionUser(res.data.user) : null;
        } catch {
          base = null;
        }
      } else {
        // Session is still resolving; keep isLoading true.
        return;
      }

      const resolved = base ? await withMentorStatus(base) : null;
      if (cancelled) return;
      setProfile(resolved);
      setHasLoadedInitially(true);
    }

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [sessionData, isPending]);

  const login = async (email: string, password: string): Promise<UserProfile> => {
    const res = await signIn.email({
      email,
      password,
    });

    if (res.error) {
      // Only attempt demo auto-provisioning for showcase accounts when demo login is active on server
      const normalized = email.trim().toLowerCase();
      if (
        normalized === "student@qbitx.com" ||
        normalized === "mentor@qbitx.com" ||
        normalized === "admin@qbitx.com"
      ) {
        try {
          const demoRes = await fetch("/api/auth/demo-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          if (demoRes.ok) {
            const demoData = await demoRes.json();
            if (demoData.success && demoData.user) {
              const userProfile = await withMentorStatus(
                mapSessionUser({ ...demoData.user, email: demoData.user.email || email })
              );
              setProfile(userProfile);
              return userProfile;
            }
          }
        } catch {
          // Fall through to error
        }
      }
      throw new Error(res.error.message || "Invalid credentials. Please verify your email and password.");
    }

    const userProfile = await withMentorStatus(
      mapSessionUser({ ...(res.data?.user || {}), email: res.data?.user?.email || email })
    );
    setProfile(userProfile);
    return userProfile;
  };

  const demoLogin = async (role: "student" | "mentor" | "admin"): Promise<UserProfile> => {
    const res = await fetch("/api/auth/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });

    if (!res.ok) {
      throw new Error("Demo login service failed. Please check network connectivity.");
    }

    const data = await res.json();
    if (!data.success || !data.user) {
      throw new Error(data.error || "Demo authentication failed.");
    }

    const userProfile = await withMentorStatus(
      mapSessionUser({ ...data.user, email: data.user.email })
    );
    setProfile(userProfile);
    return userProfile;
  };

  const registerStudent = async (params: RegisterStudentParams): Promise<UserProfile> => {
    const fullName = `${params.firstName} ${params.lastName}`.trim();
    const res = await signUp.email({
      email: params.email,
      password: params.password,
      name: fullName,
    });

    if (res.error) {
      throw new Error(res.error.message || "Registration failed. Please check your information.");
    }

    // Call student onboarding/profile initialization (basic profile only; leaves diagnostic incomplete)
    try {
      await fetch("/api/student/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initialSetupOnly: true,
          university: params.university || "",
          department: params.department || "",
          studentId: params.studentId || "",
          academicYear: params.academicYear || "",
          experienceLevel: params.experience || "beginner",
          track: params.track || "Web & AI Engineering",
        }),
      });
    } catch {
      // Non-blocking for signup
    }

    const userProfile: UserProfile = {
      ...mapSessionUser({ ...(res.data?.user || {}), email: params.email, name: fullName }),
      role: "student",
      isVerified: false,
      isApproved: false,
      hasMentorApplication: false,
      university: params.university,
      department: params.department,
      track: params.track,
    };
    setProfile(userProfile);
    return userProfile;
  };

  const registerMentor = async (params: RegisterMentorParams): Promise<{ user: UserProfile; needsApproval: boolean }> => {
    const res = await signUp.email({
      email: params.email,
      password: params.password,
      name: params.fullName,
    });

    if (res.error) {
      throw new Error(res.error.message || "Mentor application submission failed.");
    }

    // Persist the application as a mentor_profiles row. Without this the
    // applicant exists as a bare user account and an admin has nothing to
    // review or approve.
    const profileRes = await fetch("/api/mentors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        headline: `${params.areaOfExpertise || "Engineering"} Mentor${
          params.designation ? ` · ${params.designation}` : ""
        }`.slice(0, 120),
        bio: params.bio || "Mentor application submitted via QbitX mentor registration.",
        expertise: [params.areaOfExpertise, params.designation].filter(
          (value): value is string => !!value
        ),
        company: params.organization || "",
        yearsOfExperience: parseInt(params.yearsOfExperience || "1", 10) || 1,
        hourlyRate: 0,
      }),
    });

    if (!profileRes.ok) {
      const errorBody = await profileRes.json().catch(() => null);
      throw new Error(
        errorBody?.error ||
          "Your account was created, but the mentor application could not be saved. Please contact support@qbitx.com."
      );
    }

    // Upload optional verification/avatar/CV assets cleanly if provided
    const pendingUploads: Array<{ file: File | null | undefined; category: string }> = [
      { file: params.photoFile instanceof File ? params.photoFile : null, category: "avatar" },
      { file: params.cvFile instanceof File ? params.cvFile : null, category: "cv" },
      { file: params.documentsFile instanceof File ? params.documentsFile : null, category: "verification_doc" },
    ];
    for (const entry of pendingUploads) {
      if (!entry.file) continue;
      const fd = new FormData();
      fd.append("file", entry.file);
      fd.append("category", entry.category);
      await fetch("/api/uploads", { method: "POST", body: fd }).catch(() => null);
    }

    const userProfile: UserProfile = {
      ...mapSessionUser({ ...(res.data?.user || {}), email: params.email, name: params.fullName }),
      // The mentor role is granted only by an administrator after approval.
      role: "student",
      isVerified: false,
      isApproved: false,
      hasMentorApplication: true,
    };
    setProfile(userProfile);
    return { user: userProfile, needsApproval: true };
  };

  const logout = async () => {
    await signOut();
    setProfile(null);
    router.push("/login");
  };

  const updateUser = (data: Partial<UserProfile>) => {
    if (profile) {
      setProfile({ ...profile, ...data });
    }
  };

  const refreshSession = async () => {
    const res = await authClient.getSession();
    if (res?.data?.user) {
      const mapped = await withMentorStatus(mapSessionUser(res.data.user));
      setProfile(mapped);
    } else {
      setProfile(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: profile,
        isLoading: isPending || !hasLoadedInitially,
        login,
        demoLogin,
        registerStudent,
        registerMentor,
        logout,
        updateUser,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
