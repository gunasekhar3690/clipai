import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getDb, makeId, saveDb } from "@/lib/store-server";
import type { PlanTier } from "@/types";

export async function GET() {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  const ledger = db.creditsLedger
    .filter((entry) => entry.userId === user.id || entry.userId === "user-demo-001")
    .slice(0, 50);

  return NextResponse.json({ user, ledger });
}

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  const userRecord = db.users.find((u) => u.id === user.id) || db.users[0];

  const body = (await req.json()) as {
    action: "topup" | "upgrade";
    credits?: number;
    plan?: PlanTier;
  };

  const now = new Date().toISOString();

  if (body.action === "topup") {
    const added = Math.max(10, Math.min(5000, body.credits || 100));
    userRecord.credits += added;
    db.creditsLedger.unshift({
      id: makeId("cred"),
      userId: userRecord.id,
      amount: added,
      reason: `Credit pack purchase (+${added} credits)`,
      createdAt: now,
    });
    saveDb(db);
    return NextResponse.json({ user: userRecord });
  }

  if (body.action === "upgrade" && body.plan) {
    const planCredits: Record<PlanTier, number> = {
      free: 30,
      creator: 150,
      pro: 500,
      agency: 2000,
    };
    userRecord.plan = body.plan;
    const bonus = planCredits[body.plan];
    userRecord.credits += bonus;
    db.creditsLedger.unshift({
      id: makeId("cred"),
      userId: userRecord.id,
      amount: bonus,
      reason: `Upgraded to ${body.plan.toUpperCase()} plan (+${bonus} credits)`,
      createdAt: now,
    });
    saveDb(db);
    return NextResponse.json({ user: userRecord });
  }

  return NextResponse.json({ error: "Invalid billing request." }, { status: 400 });
}
