"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Ban, ExternalLink, RefreshCw, AlertCircle, Plus } from "lucide-react";

interface CertificateRecord {
  id: string;
  verificationCode: string;
  studentId: string;
  studentName: string;
  title: string;
  category: string;
  grade: string;
  skillsVerified: string[];
  status: "pending" | "issued" | "revoked";
  issuedAt: string | null;
}

interface EligibleCompletion {
  enrollmentId: string;
  userId: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
}

export function CertificateApprovalWidget() {
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [eligible, setEligible] = useState<EligibleCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor/certificates");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load certificates");
      setCertificates(json.data?.certificates || []);
      setEligible(json.data?.eligibleCompletions || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Failed to load certificate registry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleCertAction = async (certificateId: string, action: "approve" | "revoke") => {
    setBusyId(certificateId);
    setError(null);
    try {
      const res = await fetch("/api/mentor/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, certificateId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to update certificate");
      setCertificates((prev) => prev.map((c) => (c.id === certificateId ? json.data : c)));
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Certificate update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueEligible = async (item: EligibleCompletion) => {
    setBusyId(item.enrollmentId);
    setError(null);
    try {
      const res = await fetch("/api/mentor/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "issue",
          studentId: item.userId,
          courseId: item.courseId,
          title: `${item.courseTitle} — Verified Track Certificate`,
          category: "Course Completion",
          grade: "Distinction (95%)",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to issue certificate");
      setCertificates((prev) => [json.data, ...prev]);
      setEligible((prev) => prev.filter((e) => e.enrollmentId !== item.enrollmentId));
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : "") || "Certificate issuance failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-500" />
            <span>Certificate Approval &amp; Cryptographic Issuance</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Review cohort eligibility, mint verifiable QBX credentials, and audit /verify-certificate links
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {eligible.length > 0 && (
        <div className="p-5 rounded-3xl bg-amber-500/5 border border-amber-500/20 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Ready to Certify (100% Course Completion)
          </h3>
          <div className="space-y-2">
            {eligible.map((item) => (
              <div
                key={item.enrollmentId}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-card border border-border"
              >
                <div className="text-xs">
                  <strong className="text-foreground">{item.studentName}</strong> completed{" "}
                  <span className="text-muted-foreground">{item.courseTitle}</span>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.enrollmentId}
                  onClick={() => handleIssueEligible(item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Issue Certificate</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-muted/40 animate-pulse border border-border" />
          ))}
        </div>
      ) : certificates.length === 0 ? (
        <div className="p-10 rounded-3xl bg-card border border-border text-center text-xs text-muted-foreground">
          No certificates awaiting review or issued yet.
        </div>
      ) : (
        <div className="space-y-3">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="p-5 rounded-3xl bg-card border border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      cert.status === "issued"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : cert.status === "pending"
                        ? "bg-amber-500/15 text-amber-600"
                        : "bg-rose-500/15 text-rose-600"
                    }`}
                  >
                    {cert.status}
                  </span>
                  <code className="px-2 py-0.5 rounded-lg bg-muted text-[11px] font-mono font-bold">
                    {cert.verificationCode}
                  </code>
                  <span className="text-[11px] text-muted-foreground font-semibold">{cert.grade}</span>
                </div>
                <h3 className="text-sm font-extrabold">{cert.title}</h3>
                <p className="text-xs text-muted-foreground">
                  Recipient: <strong className="text-foreground">{cert.studentName}</strong> • {cert.category}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href={`/verify-certificate?id=${encodeURIComponent(cert.verificationCode)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/60 hover:bg-muted border border-border text-xs font-bold"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Verify Page
                </Link>

                {cert.status !== "issued" && (
                  <button
                    type="button"
                    disabled={busyId === cert.id}
                    onClick={() => handleCertAction(cert.id, "approve")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Issue
                  </button>
                )}

                {cert.status === "issued" && (
                  <button
                    type="button"
                    disabled={busyId === cert.id}
                    onClick={() => handleCertAction(cert.id, "revoke")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-bold"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
