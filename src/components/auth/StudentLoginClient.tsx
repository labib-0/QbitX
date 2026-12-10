"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { ErrorAlert } from "@/components/auth/ErrorAlert";
import { useAuth } from "@/context/authContext";
import { Eye, EyeOff, RefreshCw, ArrowRight, Sparkles, GraduationCap } from "lucide-react";

export function StudentLoginClient({ demoModeEnabled }: { demoModeEnabled: boolean }) {
  const [email, setEmail] = useState(demoModeEnabled ? "student@qbitx.com" : "");
  const [password, setPassword] = useState(demoModeEnabled ? "password123" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { user, login, demoLogin } = useAuth();
  const router = useRouter();
  const [redirectTo, setRedirectTo] = useState<string>("");

  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window !== "undefined") {
        const redirect = new URLSearchParams(window.location.search).get("redirect");
        if (redirect && redirect.startsWith("/") && !redirect.startsWith("//")) {
          setRedirectTo(redirect);
        }
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (user) {
      if (redirectTo && user.role === "student") {
        router.push(redirectTo);
      } else if (
        user.role === "admin" ||
        user.role === "super_admin" ||
        user.email.includes("admin")
      ) {
        router.push("/admin/dashboard");
      } else if (
        user.role === "mentor" ||
        user.email.includes("mentor") ||
        user.email === "sarah.chen@qbitx.com"
      ) {
        router.push("/mentor/dashboard");
      } else {
        router.push("/student/dashboard");
      }
    }
  }, [user, router, redirectTo]);

  const handleInstantDemoLogin = async () => {
    setError("");
    setLoading(true);
    try {
      await demoLogin("student");
      router.push(redirectTo || "/student/dashboard");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to log in with student demo credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const loggedInUser = await login(email, password);
      if (redirectTo && loggedInUser.role === "student") {
        router.push(redirectTo);
      } else if (
        loggedInUser.role === "admin" ||
        loggedInUser.role === "super_admin" ||
        loggedInUser.email.includes("admin")
      ) {
        router.push("/admin/dashboard");
      } else if (
        loggedInUser.role === "mentor" ||
        loggedInUser.email.includes("mentor") ||
        loggedInUser.email === "sarah.chen@qbitx.com"
      ) {
        router.push("/mentor/dashboard");
      } else {
        router.push("/student/dashboard");
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Invalid credentials. Please verify your email and password."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout illustrationType="login">
      <div className="space-y-1">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-sky-600 dark:text-sky-400 font-heading">
          Student Portal Sign In
        </h2>
        <p className="text-xs text-muted-foreground">
          Log in to access your student dashboard, capstone projects &amp; AI mentor.
        </p>
      </div>

      {demoModeEnabled && (
        <div className="bg-sky-500/10 border border-sky-500/20 p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div>
            <div className="flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300">
              <GraduationCap className="h-4 w-4" />
              <span>Demo Student: Jeifer Gomes (NDUB CSE)</span>
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              student@qbitx.com • password123
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleInstantDemoLogin}
            className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white px-3.5 py-2 rounded-xl font-bold text-xs transition-colors shadow-sm whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>1-Click Student Login</span>
          </button>
        </div>
      )}

      <ErrorAlert message={error} onDismiss={() => setError("")} />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={demoModeEnabled ? "student@qbitx.com" : "you@example.com"}
            required
            className="w-full rounded-2xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-4 py-3.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-colors"
          />
        </div>

        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
            className="w-full rounded-2xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-4 py-3.5 pr-11 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white px-4 py-3.5 text-sm font-bold shadow-lg shadow-sky-500/25 transition-all font-heading"
        >
          {loading ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>Verifying Credentials...</span>
            </>
          ) : (
            <>
              <span>Sign In as Student</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="flex items-center justify-between text-xs pt-2">
        <Link href="/forgot-password" className="text-sky-600 dark:text-sky-400 hover:underline font-semibold">
          Forgot Password?
        </Link>
        <Link href="/register/student" className="text-muted-foreground hover:text-foreground font-semibold">
          Create Student Account →
        </Link>
      </div>
    </AuthLayout>
  );
}
