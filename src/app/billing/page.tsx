"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, CreditCard, Sparkles } from "lucide-react";
import { StudioShell } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CreditsLedgerEntry, PlanTier, User } from "@/types";

export default function BillingPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery<{ user: User; ledger: CreditsLedgerEntry[] }>({
    queryKey: ["credits"],
    queryFn: async () => {
      const res = await fetch("/api/credits");
      return res.json();
    },
  });

  const billingMutation = useMutation({
    mutationFn: async (payload: { action: "topup" | "upgrade"; credits?: number; plan?: PlanTier }) => {
      const res = await fetch("/api/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["credits"] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
  });

  const user = data?.user;
  const ledger = data?.ledger || [];

  return (
    <StudioShell
      title="Account & Billing"
    >
      <div className="grid gap-6 lg:grid-cols-12 mb-8">
        <Card className="p-6 lg:col-span-5 border-violet-500/30 glow-violet">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Current Plan
            </span>
            <Badge variant="lime" className="uppercase">
              {user?.plan || "pro"}
            </Badge>
          </div>
          <div className="flex items-baseline gap-2">
            <Coins className="h-6 w-6 text-lime-400" />
            <span className="font-display text-4xl font-bold text-white">
              {user?.credits ?? 0}
            </span>
            <span className="text-sm text-slate-400">credits available</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Account: {user?.email || "demo@clipforge.ai"}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="cyan"
              onClick={() => billingMutation.mutate({ action: "topup", credits: 100 })}
            >
              <Sparkles className="h-3.5 w-3.5" />
              +100 Credits Pack
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => billingMutation.mutate({ action: "upgrade", plan: "agency" })}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Upgrade Agency
            </Button>
          </div>
        </Card>

        <Card className="p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-bold text-white mb-4">
            Switch Plan Tier (Instant Test Checkout)
          </h2>
          <div className="grid sm:grid-cols-4 gap-3">
            {(["free", "creator", "pro", "agency"] as PlanTier[]).map((plan) => (
              <button
                key={plan}
                type="button"
                onClick={() => billingMutation.mutate({ action: "upgrade", plan })}
                className={`rounded-xl border p-3 text-left transition ${
                  user?.plan === plan
                    ? "border-lime-400/60 bg-lime-400/10"
                    : "border-white/10 bg-white/[0.03] hover:border-violet-500/40"
                }`}
              >
                <div className="font-display text-sm font-bold text-white capitalize">
                  {plan}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {plan === "free"
                    ? "30 credits"
                    : plan === "creator"
                      ? "150 credits"
                      : plan === "pro"
                        ? "500 credits"
                        : "2,000 credits"}
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Credits Ledger */}
      <Card className="p-6">
        <h2 className="font-display text-lg font-bold text-white mb-4">Credits Ledger</h2>
        <div className="space-y-2">
          {ledger.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded-xl border border-white/8 bg-black/30 px-4 py-3 text-xs"
            >
              <div>
                <p className="font-medium text-white">{entry.reason}</p>
                <p className="text-[11px] text-slate-500">
                  {new Date(entry.createdAt).toLocaleString()}
                </p>
              </div>
              <Badge variant={entry.amount >= 0 ? "lime" : "muted"}>
                {entry.amount >= 0 ? `+${entry.amount}` : entry.amount} credits
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </StudioShell>
  );
}
