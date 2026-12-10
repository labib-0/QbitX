"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Loader2, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/authContext";
import type { PlanEntitlements } from "@/server/db/schema";

interface PlanDisplayItem {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  priceCents: number;
  interval: string;
  features: string[];
  entitlements?: PlanEntitlements;
}

const FALLBACK_PLANS: PlanDisplayItem[] = [
  {
    id: "plan-free",
    slug: "free",
    name: "Free Starter",
    tagline: "Everything you need to kickstart your software engineering journey.",
    priceCents: 0,
    interval: "month",
    features: [
      "Access to foundational projects & guilds",
      "25 AI Mentor messages per day",
      "50 AI Mock Interviews per month",
      "Public portfolio & LaTeX CV generator",
    ],
  },
  {
    id: "plan-pro",
    slug: "pro",
    name: "QbitX Pro",
    tagline: "Advanced AI mentorship, unlimited interviews, and capstone code reviews.",
    priceCents: 2900,
    interval: "month",
    features: [
      "All Free features included",
      "500 AI Mentor & Debugging messages/day",
      "200 AI Mock Interviews & resume scoring/mo",
      "Premium System Design & Microservices tracks",
      "Unlimited sandboxed AI Code Reviews",
    ],
  },
  {
    id: "plan-institution",
    slug: "institution",
    name: "University & Guild",
    tagline: "Custom cohort plans for universities, labs, and engineering bootcamps.",
    priceCents: 19900,
    interval: "month",
    features: [
      "All Pro features across up to 500 seats",
      "Custom organization tracks & cohort supervision",
      "Dedicated analytics, audit logs & PASS intervention center",
      "White-labeled portfolio verification",
    ],
  },
];

export function PricingSection() {
  const { user } = useAuth();
  const router = useRouter();
  const [plans, setPlans] = useState<PlanDisplayItem[]>(FALLBACK_PLANS);
  const [billingMode, setBillingMode] = useState<"stripe" | "demo">("demo");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/billing/plans")
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.data) && json.data.length > 0) {
          setPlans(json.data);
          if (json.mode === "stripe" || json.mode === "demo") {
            setBillingMode(json.mode);
          }
        }
      })
      .catch(() => {
        // Retain static pricing fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectPlan = async (plan: PlanDisplayItem) => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!user) {
      router.push(`/register/student?plan=${encodeURIComponent(plan.slug)}`);
      return;
    }

    setLoadingPlan(plan.slug);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planSlug: plan.slug }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Unable to initiate checkout.");
      }

      if (json.data?.completedImmediately) {
        setStatusMessage(
          `Activated ${plan.name} plan (${json.data.mode === "stripe" ? "Stripe" : "Demo Checkout"}). Redirecting to dashboard...`
        );
        const dest =
          user.role === "admin" || user.role === "super_admin"
            ? "/admin/dashboard"
            : user.role === "mentor"
            ? "/mentor/dashboard"
            : "/student/dashboard?tab=Settings";
        setTimeout(() => router.push(dest), 600);
      } else if (json.data?.checkoutUrl) {
        window.location.assign(json.data.checkoutUrl);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to start checkout.");
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <section id="pricing" className="py-24 bg-background">
      <div className="container mx-auto px-4 md:px-6 lg:px-8">
        <div className="text-center space-y-4 mb-12">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-600 dark:text-sky-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{billingMode === "stripe" ? "Stripe Live Billing" : "Instant Activation & Demo Checkout"}</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">Simple, Transparent Pricing</h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Invest in your future. Start for free and upgrade when you&apos;re ready to accelerate your engineering career.
          </p>
        </div>

        {statusMessage && (
          <div className="max-w-3xl mx-auto mb-8 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="max-w-3xl mx-auto mb-8 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold flex items-center justify-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {plans.map((plan) => {
            const isPopular = plan.slug === "pro";
            const priceLabel = plan.priceCents === 0 ? "$0" : `$${Math.round(plan.priceCents / 100)}`;
            const ctaLabel = user
              ? plan.slug === "free"
                ? "Switch to Free"
                : `Upgrade to ${plan.name}`
              : plan.slug === "free"
              ? "Get Started Free"
              : `Start with ${plan.name}`;

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col p-8 rounded-3xl border bg-card transition-shadow ${
                  isPopular ? "border-primary ring-2 ring-primary shadow-xl shadow-primary/10" : "border-border"
                }`}
              >
                {isPopular && (
                  <div className="absolute top-4 right-4">
                    <Badge className="bg-sky-500 text-white hover:bg-sky-600">Most Popular</Badge>
                  </div>
                )}

                <div className="mb-8">
                  <h3 className="text-2xl font-bold mb-2">{plan.name}</h3>
                  <p className="text-muted-foreground text-sm min-h-10">{plan.tagline}</p>
                </div>

                <div className="mb-8 flex items-baseline gap-1">
                  <span className="text-5xl font-black">{priceLabel}</span>
                  <span className="text-muted-foreground font-medium">/{plan.interval}</span>
                </div>

                <ul className="space-y-4 mb-8 flex-1">
                  {plan.features.map((feature, i) => (
                    <li key={i} className="flex items-center text-sm">
                      <Check className="h-4 w-4 mr-3 shrink-0 text-primary" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  type="button"
                  variant={isPopular ? "default" : "outline"}
                  disabled={loadingPlan === plan.slug}
                  onClick={() => void handleSelectPlan(plan)}
                  className={`w-full rounded-full h-12 text-base font-bold ${
                    isPopular ? "shadow-lg hover:shadow-primary/25" : ""
                  }`}
                >
                  {loadingPlan === plan.slug ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing...
                    </span>
                  ) : (
                    ctaLabel
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
