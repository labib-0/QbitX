"use client";

import { useCallback, useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Settings,
  Bell,
  Trash2,
  Moon,
  AlertTriangle,
  RefreshCw,
  CreditCard,
  Receipt,
  CheckCircle2,
  Sparkles,
  Download,
  Shield,
  KeyRound,
  Monitor,
  LogOut,
} from "lucide-react";
import { useAuth } from "@/context/authContext";
import { useRouter } from "next/navigation";
import type { PlanEntitlements } from "@/server/db/schema";

interface BillingPlanInfo {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  priceCents: number;
  interval: string;
  entitlements: PlanEntitlements;
}

interface BillingInvoiceItem {
  id: string;
  invoiceNumber: string;
  planSlug: string;
  amountCents: number;
  currency: string;
  status: string;
  description: string;
  issuedAt: string;
  hostedUrl?: string | null;
}

interface BillingSnapshot {
  mode: "stripe" | "demo";
  activePlan: BillingPlanInfo;
  subscription: {
    id: string;
    planSlug: string;
    status: string;
    provider: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  } | null;
  entitlements: PlanEntitlements;
  usage: {
    aiMessagesToday: number;
    codeReviewsToday: number;
    mockInterviewsThisMonth: number;
  };
  invoices: BillingInvoiceItem[];
}

interface SessionItem {
  id: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  isCurrent: boolean;
  isExpired: boolean;
}

export function SettingsWidget() {
  const { logout } = useAuth();
  const router = useRouter();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [emailNotifs, setEmailNotifs] = useState(true);
  const [passNotifs, setPassNotifs] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Billing state
  const [billing, setBilling] = useState<BillingSnapshot | null>(null);
  const [plans, setPlans] = useState<BillingPlanInfo[]>([]);
  const [billingLoading, setBillingLoading] = useState(true);
  const [billingActionId, setBillingActionId] = useState<string | null>(null);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  // Security & Privacy state
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdNotice, setPwdNotice] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [exportingData, setExportingData] = useState(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await fetch("/api/student/sessions", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && Array.isArray(json.data)) {
        setSessions(json.data);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadBilling = useCallback(async () => {
    setBillingLoading(true);
    try {
      const [subRes, plansRes] = await Promise.all([
        fetch("/api/billing/subscription", { cache: "no-store" }),
        fetch("/api/billing/plans", { cache: "no-store" }),
      ]);
      const subJson = await subRes.json().catch(() => ({}));
      const plansJson = await plansRes.json().catch(() => ({}));
      if (subRes.ok && subJson.success) {
        setBilling(subJson.data);
      }
      if (plansRes.ok && plansJson.success && Array.isArray(plansJson.data)) {
        setPlans(plansJson.data);
      }
    } catch {
      // Non-fatal fallback
    } finally {
      setBillingLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        void loadBilling();
        void loadSessions();
      }
    });
    return () => {
      active = false;
    };
  }, [loadBilling, loadSessions]);

  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDeleteModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showDeleteModal]);

  const handleCheckoutUpgrade = async (planSlug: string) => {
    setBillingActionId(`checkout-${planSlug}`);
    setBillingNotice(null);
    setBillingError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planSlug }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update subscription plan.");
      }

      if (json.data?.completedImmediately && json.data?.snapshot) {
        setBilling(json.data.snapshot);
        setBillingNotice(`Plan updated to ${json.data.snapshot.activePlan.name} with receipt issued.`);
      } else if (json.data?.checkoutUrl) {
        window.location.assign(json.data.checkoutUrl);
      }
    } catch (err: unknown) {
      setBillingError(err instanceof Error ? err.message : "Could not process plan change.");
    } finally {
      setBillingActionId(null);
    }
  };

  const handlePortalAction = async (action: "cancel" | "resume") => {
    setBillingActionId(action);
    setBillingNotice(null);
    setBillingError(null);
    try {
      const res = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update billing status.");
      }
      if (json.data?.portalUrl) {
        window.location.assign(json.data.portalUrl);
        return;
      }
      if (json.data?.snapshot) {
        setBilling(json.data.snapshot);
      }
      setBillingNotice(
        action === "cancel"
          ? "Subscription scheduled for cancellation at period end."
          : "Subscription renewed cleanly."
      );
    } catch (err: unknown) {
      setBillingError(err instanceof Error ? err.message : "Portal action failed.");
    } finally {
      setBillingActionId(null);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    setSecurityNotice(null);
    setSecurityError(null);
    try {
      const res = await fetch("/api/student/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to revoke session");
      }
      setSecurityNotice(json.message || "Session revoked.");
      await loadSessions();
    } catch (err: unknown) {
      setSecurityError(err instanceof Error ? err.message : "Failed to revoke session.");
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingId("others");
    setSecurityNotice(null);
    setSecurityError(null);
    try {
      const res = await fetch("/api/student/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeOthers: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to revoke other sessions");
      }
      setSecurityNotice(json.message || "Other sessions signed out.");
      await loadSessions();
    } catch (err: unknown) {
      setSecurityError(err instanceof Error ? err.message : "Failed to sign out other devices.");
    } finally {
      setRevokingId(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdNotice(null);
    setPwdError(null);
    setPwdSaving(true);
    try {
      const res = await fetch("/api/student/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          revokeOtherSessions,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update password.");
      }
      setPwdNotice(json.message || "Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      if (revokeOtherSessions) {
        await loadSessions();
      }
    } catch (err: unknown) {
      setPwdError(err instanceof Error ? err.message : "Unable to update password.");
    } finally {
      setPwdSaving(false);
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    setSecurityNotice(null);
    setSecurityError(null);
    try {
      const res = await fetch("/api/student/account/export");
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Failed to export personal data.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `qbitx-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setSecurityNotice("Personal data JSON archive exported.");
    } catch (err: unknown) {
      setSecurityError(err instanceof Error ? err.message : "Failed to download data archive.");
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (confirmText !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm account termination.');
      return;
    }

    try {
      setDeleting(true);
      setDeleteError(null);

      const res = await fetch("/api/student/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmText }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete account. Please try again.");
      }

      await logout();
      setShowDeleteModal(false);
      router.push("/");
    } catch (err: unknown) {
      setDeleteError((err instanceof Error ? err.message : "") || "An unexpected error occurred during account deletion.");
      setDeleting(false);
    }
  };

  const activeSlug = billing?.activePlan?.slug || "free";
  const aiQuota = billing?.entitlements?.aiMessagesPerDay || 25;
  const aiUsed = billing?.usage?.aiMessagesToday || 0;
  const aiPct = Math.min(100, Math.round((aiUsed / Math.max(1, aiQuota)) * 100));

  const interviewQuota = billing?.entitlements?.mockInterviewsPerMonth || 5;
  const interviewUsed = billing?.usage?.mockInterviewsThisMonth || 0;
  const interviewPct = Math.min(100, Math.round((interviewUsed / Math.max(1, interviewQuota)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-foreground tracking-tight font-heading flex items-center gap-2">
            <Settings className="h-5 w-5 text-purple-500" />
            <span>Platform, Billing &amp; Account Settings</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Manage subscription plans, usage entitlements, invoices, theme preferences, and account security.
          </p>
        </div>
      </div>

      {/* Billing & Plan Entitlements Card */}
      <div className="rounded-3xl border border-border bg-card p-6 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-base text-foreground flex items-center gap-2 font-heading">
              <CreditCard className="h-4.5 w-4.5 text-sky-500" />
              <span>Billing &amp; Plan</span>
            </h3>
            <p className="text-xs text-muted-foreground">
              {billing?.mode === "stripe"
                ? "Managed via Stripe Checkout & Customer Portal"
                : "Running in deterministic Demo Checkout mode (no card charges applied)"}
            </p>
          </div>
          {billing && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-extrabold text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {billing.activePlan.name} (
                {billing.activePlan.priceCents === 0
                  ? "$0/mo"
                  : `$${Math.round(billing.activePlan.priceCents / 100)}/${billing.activePlan.interval}`}
                )
              </span>
            </span>
          )}
        </div>

        {billingNotice && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{billingNotice}</span>
          </div>
        )}

        {billingError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold">
            {billingError}
          </div>
        )}

        {billingLoading ? (
          <div className="h-28 rounded-2xl bg-muted/40 animate-pulse" />
        ) : (
          <>
            {/* Usage Meters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Daily AI Mentor Messages</span>
                  <span className="font-mono">
                    {aiUsed} / {aiQuota}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all"
                    style={{ width: `${aiPct}%` }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Monthly Mock Interviews</span>
                  <span className="font-mono">
                    {interviewUsed} / {interviewQuota}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all"
                    style={{ width: `${interviewPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Available Plans Switcher */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {plans.map((p) => {
                const isCurrent = p.slug === activeSlug && billing?.subscription?.status !== "canceled";
                const busy = billingActionId === `checkout-${p.slug}`;
                return (
                  <div
                    key={p.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                      isCurrent ? "border-sky-500 bg-sky-500/5" : "border-border bg-background/60"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">{p.name}</span>
                        <span className="font-mono text-xs font-bold">
                          {p.priceCents === 0 ? "$0" : `$${Math.round(p.priceCents / 100)}/${p.interval}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">{p.tagline}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent || busy}
                      onClick={() => void handleCheckoutUpgrade(p.slug)}
                      className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                        isCurrent
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default"
                          : "bg-sky-500 hover:bg-sky-600 text-white disabled:opacity-50"
                      }`}
                    >
                      {busy ? "Processing..." : isCurrent ? "Current Plan" : `Switch to ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Cancel / Resume Controls */}
            {billing?.subscription && billing.subscription.planSlug !== "free" && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-muted/30 border border-border text-xs">
                <div>
                  <span className="font-bold text-foreground">
                    Status:{" "}
                    <span className="uppercase">
                      {billing.subscription.cancelAtPeriodEnd
                        ? "Cancels at period end"
                        : billing.subscription.status}
                    </span>
                  </span>
                  <span className="text-muted-foreground ml-2">
                    Period ends {new Date(billing.subscription.currentPeriodEnd).toLocaleDateString()}
                  </span>
                </div>
                {billing.subscription.cancelAtPeriodEnd || billing.subscription.status === "canceled" ? (
                  <button
                    type="button"
                    disabled={billingActionId === "resume"}
                    onClick={() => void handlePortalAction("resume")}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    {billingActionId === "resume" ? "Resuming..." : "Resume Plan"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={billingActionId === "cancel"}
                    onClick={() => void handlePortalAction("cancel")}
                    className="px-3.5 py-1.5 rounded-xl bg-muted hover:bg-rose-500/15 hover:text-rose-500 border border-border font-bold transition-colors"
                  >
                    {billingActionId === "cancel" ? "Canceling..." : "Cancel Subscription"}
                  </button>
                )}
              </div>
            )}

            {/* Invoices History Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Receipt className="h-3.5 w-3.5 text-sky-500" />
                <span>Billing Invoices ({billing?.invoices.length ?? 0})</span>
              </h4>
              {!billing?.invoices.length ? (
                <p className="text-xs text-muted-foreground py-3 px-4 rounded-2xl bg-muted/30 border border-border">
                  No paid invoices generated yet on this account.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 text-muted-foreground font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Invoice</th>
                        <th className="py-2.5 px-3">Plan</th>
                        <th className="py-2.5 px-3">Amount</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {billing.invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-muted/20">
                          <td className="py-2.5 px-3 font-mono font-bold">{inv.invoiceNumber}</td>
                          <td className="py-2.5 px-3 capitalize">{inv.planSlug}</td>
                          <td className="py-2.5 px-3 font-bold">${(inv.amountCents / 100).toFixed(2)}</td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold uppercase">
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <a
                              href={inv.hostedUrl || `/api/billing/subscription?receiptId=${encodeURIComponent(inv.id)}`}
                              className="inline-flex items-center gap-1 text-sky-500 hover:underline font-bold"
                            >
                              <Download className="h-3 w-3" />
                              <span>Download</span>
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="rounded-3xl border border-border bg-card p-6 space-y-6 shadow-sm">
        {/* Theme Settings */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-3">
          <h3 className="font-extrabold text-sm text-foreground flex items-center gap-2 font-heading">
            <Moon className="h-4 w-4 text-sky-500" />
            <span>Appearance &amp; Theme</span>
          </h3>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Switch between Light Mode and Dark Mode</span>
            <ThemeToggle />
          </div>
        </div>

        {/* Notifications Settings */}
        <div className="p-4 rounded-2xl bg-muted/40 border border-border space-y-3">
          <h3 className="font-extrabold text-sm text-foreground flex items-center gap-2 font-heading">
            <Bell className="h-4 w-4 text-purple-500" />
            <span>Notification Preferences</span>
          </h3>

          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-foreground font-semibold">Email notifications for assignment due dates</span>
              <input
                type="checkbox"
                checked={emailNotifs}
                onChange={() => setEmailNotifs(!emailNotifs)}
                className="rounded border-border text-sky-500 focus:ring-sky-500"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-foreground font-semibold">Mentor review updates and feedback alerts</span>
              <input
                type="checkbox"
                checked={passNotifs}
                onChange={() => setPassNotifs(!passNotifs)}
                className="rounded border-border text-sky-500 focus:ring-sky-500"
              />
            </label>
          </div>
        </div>

        {/* Security & Privacy Controls */}
        <div
          id="security-privacy"
          className="p-4 sm:p-5 rounded-2xl bg-muted/40 border border-border space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm text-foreground flex items-center gap-2 font-heading">
                <Shield className="h-4 w-4 text-emerald-500" />
                <span>Security &amp; Privacy</span>
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Manage active signed-in devices, update your password, or export your QbitX data archive.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportData}
              disabled={exportingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-muted px-3.5 py-2 text-xs font-bold text-foreground transition-colors disabled:opacity-50"
            >
              {exportingData ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 text-sky-500" />
              )}
              <span>Download My Data (JSON)</span>
            </button>
          </div>

          {securityNotice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              {securityNotice}
            </div>
          )}
          {securityError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
              {securityError}
            </div>
          )}

          {/* Active Sessions */}
          <div className="space-y-2.5 pt-2 border-t border-border">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Monitor className="h-3.5 w-3.5 text-sky-500" />
                Active Devices &amp; Sessions ({sessions.length})
              </span>
              {sessions.filter((s) => !s.isCurrent).length > 0 && (
                <button
                  type="button"
                  disabled={revokingId === "others"}
                  onClick={handleRevokeOtherSessions}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
                >
                  <LogOut className="h-3 w-3" />
                  <span>{revokingId === "others" ? "Signing out..." : "Sign out other devices"}</span>
                </button>
              )}
            </div>

            {sessionsLoading ? (
              <div className="h-12 rounded-xl bg-muted animate-pulse" />
            ) : sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active session records found.</p>
            ) : (
              <div className="space-y-2">
                {sessions.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground truncate max-w-xs">
                          {s.userAgent}
                        </span>
                        {s.isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            Current Session
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        IP: {s.ipAddress} · Expires {new Date(s.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        disabled={revokingId === s.id}
                        onClick={() => handleRevokeSession(s.id)}
                        className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-[11px] font-bold hover:bg-muted transition-colors disabled:opacity-50"
                      >
                        {revokingId === s.id ? "Revoking..." : "Revoke"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Change Password Form */}
          <form onSubmit={handleChangePassword} className="space-y-3 pt-3 border-t border-border">
            <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-amber-500" />
              Change Password
            </h4>

            {pwdNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                {pwdNotice}
              </div>
            )}
            {pwdError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold">
                {pwdError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="current-password" className="font-semibold block">
                  Current Password
                </label>
                <input
                  id="current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-password" className="font-semibold block">
                  New Password (min 8 chars)
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={revokeOtherSessions}
                  onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                  className="rounded border-border text-sky-500 focus:ring-sky-500"
                />
                <span>Sign out all other devices after updating password</span>
              </label>

              <button
                type="submit"
                disabled={pwdSaving}
                className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition-colors"
              >
                {pwdSaving ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>

        {/* Danger Zone: Delete Account */}
        <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/20 space-y-3">
          <h3 className="font-extrabold text-sm text-red-500 flex items-center gap-2 font-heading">
            <Trash2 className="h-4 w-4" />
            <span>Danger Zone</span>
          </h3>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <span className="font-bold text-foreground">Permanently remove student account</span>
              <p className="text-muted-foreground text-[11px]">
                Deletes all enrolled courses, progress records, project submissions, and certificates from PostgreSQL.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmText("");
                setDeleteError(null);
                setShowDeleteModal(true);
              }}
              className="rounded-xl bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 px-4 py-2 text-xs font-bold transition-all shrink-0"
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm permanent deletion"
        >
          <div className="w-full max-w-md rounded-3xl border border-red-500/30 bg-card p-6 sm:p-8 space-y-4 shadow-2xl">
            <div className="text-center space-y-2">
              <div className="h-12 w-12 rounded-2xl bg-red-500/10 text-red-500 mx-auto flex items-center justify-center">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="font-extrabold text-lg text-foreground font-heading">Confirm Permanent Deletion</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                This operation is irreversible. All your enrolled courses, lesson progress, submissions, and verified credentials will be permanently erased.
              </p>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold">
                {deleteError}
              </div>
            )}

            <div className="space-y-1 text-xs">
              <label className="font-bold text-foreground block">
                Type <strong className="text-red-500">DELETE</strong> to confirm:
              </label>
              <input
                type="text"
                placeholder="DELETE"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="w-full rounded-xl bg-muted/40 border border-border px-3.5 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500 font-mono text-center uppercase"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 rounded-xl bg-muted py-2.5 text-xs font-bold text-foreground hover:bg-muted/80"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting || confirmText !== "DELETE"}
                className="flex-1 rounded-xl bg-red-500 text-white py-2.5 text-xs font-bold hover:bg-red-600 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                {deleting ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Permanently</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
