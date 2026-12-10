import Link from "next/link";
import type { Metadata } from "next";
import { db, schema } from "@/server/db";
import { eq, or } from "drizzle-orm";
import { ShieldCheck, ShieldAlert, Search, Award, ArrowLeft, CheckCircle2, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; code?: string }>;
}): Promise<Metadata> {
  const { id, code } = await searchParams;
  const resolvedCode = (id || code)?.trim();
  const title = resolvedCode
    ? `Verify Certificate ${resolvedCode}`
    : "Certificate Verification Registry";
  const description =
    "Verify authentic QbitX course and capstone completion credentials directly against the PostgreSQL registry.";

  return {
    title,
    description,
    openGraph: {
      title: `${title} | QbitX`,
      description,
      type: "website",
    },
  };
}

export default async function VerifyCertificatePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; code?: string }>;
}) {
  const { id, code } = await searchParams;
  const queryId = (id || code)?.trim() || "";

  let certRecord: typeof schema.certificates.$inferSelect | null = null;
  if (queryId) {
    const matches = await db
      .select()
      .from(schema.certificates)
      .where(
        or(
          eq(schema.certificates.verificationCode, queryId),
          eq(schema.certificates.id, queryId)
        )
      )
      .limit(1);
    certRecord = matches[0] || null;
  }

  const isValidIssued = Boolean(certRecord && certRecord.status === "issued");
  const isRevoked = Boolean(certRecord && certRecord.status === "revoked");
  const isPending = Boolean(certRecord && certRecord.status === "pending");

  return (
    <main className="min-h-screen bg-background text-foreground py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to QbitX</span>
          </Link>
          <span className="px-3 py-1 rounded-full bg-sky-500/10 text-sky-500 text-xs font-extrabold">
            Public Credential Registry
          </span>
        </div>

        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            QbitX Certificate Verification
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verify authentic QbitX credentials directly against the PostgreSQL certificate registry
          </p>
        </div>

        {/* Manual Lookup Form */}
        <form
          action="/verify-certificate"
          method="GET"
          className="flex flex-col sm:flex-row gap-2.5 p-3 rounded-3xl bg-card border border-border shadow-sm"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              name="id"
              defaultValue={queryId}
              placeholder="Enter credential ID (e.g. QBX-2026-88412-CSE)"
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-background border border-border text-xs font-mono outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold"
          >
            Verify Credential
          </button>
        </form>

        {/* Verification Result */}
        {!queryId ? (
          <div className="p-8 rounded-3xl bg-card border border-border text-center space-y-2">
            <Award className="h-8 w-8 text-sky-500 mx-auto" />
            <h2 className="text-sm font-extrabold">Enter a QbitX Credential Code</h2>
            <p className="text-xs text-muted-foreground">
              Example demo credential: <code className="px-2 py-0.5 rounded bg-muted font-mono">QBX-2026-88412-CSE</code>
            </p>
          </div>
        ) : !certRecord ? (
          <div className="p-8 rounded-3xl bg-rose-500/5 border border-rose-500/20 text-center space-y-2">
            <ShieldAlert className="h-10 w-10 text-rose-500 mx-auto" />
            <h2 className="text-lg font-extrabold text-rose-500">Certificate Not Found</h2>
            <p className="text-xs text-muted-foreground">
              No credential matching <code className="font-mono font-bold">{queryId}</code> exists in the QbitX registry.
            </p>
          </div>
        ) : (
          <div
            className={`p-6 sm:p-8 rounded-3xl border space-y-5 shadow-md ${
              isValidIssued
                ? "bg-card border-emerald-500/30"
                : isRevoked
                ? "bg-rose-500/5 border-rose-500/30"
                : "bg-amber-500/5 border-amber-500/30"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                {isValidIssued ? (
                  <ShieldCheck className="h-7 w-7 text-emerald-500" />
                ) : isPending ? (
                  <Clock className="h-7 w-7 text-amber-500" />
                ) : (
                  <ShieldAlert className="h-7 w-7 text-rose-500" />
                )}
                <div>
                  <div className="text-sm font-extrabold">
                    {isValidIssued
                      ? "Cryptographically Valid & Issued"
                      : isPending
                      ? "Pending Mentor Issuance"
                      : "Credential Revoked"}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    ID: {certRecord.verificationCode}
                  </div>
                </div>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase ${
                  isValidIssued
                    ? "bg-emerald-500/15 text-emerald-600"
                    : isPending
                    ? "bg-amber-500/15 text-amber-600"
                    : "bg-rose-500/15 text-rose-600"
                }`}
              >
                {certRecord.status}
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase font-bold tracking-wider text-muted-foreground">
                Awarded Credential
              </div>
              <h2 className="text-xl font-extrabold">{certRecord.title}</h2>
              <p className="text-xs text-muted-foreground">
                Issued to <strong className="text-foreground">{certRecord.studentName}</strong> • Category:{" "}
                <strong>{certRecord.category}</strong> • Grade: <strong>{certRecord.grade}</strong>
              </p>
            </div>

            {Array.isArray(certRecord.skillsVerified) && certRecord.skillsVerified.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-muted-foreground">Verified Competencies</div>
                <div className="flex flex-wrap gap-2">
                  {certRecord.skillsVerified.map((sk, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Authorized Issuer: <strong className="text-foreground">{certRecord.issuerName}</strong></span>
              <span>
                Issued Date:{" "}
                <strong>
                  {certRecord.issuedAt
                    ? new Date(certRecord.issuedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "Awaiting Sign-off"}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
