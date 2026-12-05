import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser, SESSION_COOKIE_NAME } from "@/lib/api-auth";
import { getDb, makeId, saveDb } from "@/lib/store-server";

const authSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80).optional(),
  mode: z.enum(["login", "signup", "demo"]).default("login"),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  return NextResponse.json({ user });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = authSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const db = await getDb();
    let user = db.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
    );

    if (!user) {
      const now = new Date().toISOString();
      user = {
        id: makeId("user"),
        email: parsed.data.email,
        name: parsed.data.name || parsed.data.email.split("@")[0],
        plan: "free",
        credits: 30,
        createdAt: now,
      };
      db.users.push(user);
      db.creditsLedger.unshift({
        id: makeId("cred"),
        userId: user.id,
        amount: 30,
        reason: "Free starter workspace credits",
        createdAt: now,
      });
      saveDb(db);
    }

    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Authentication failed." }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
