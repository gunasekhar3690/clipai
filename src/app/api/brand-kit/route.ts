import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { getDb, makeId, saveDb } from "@/lib/store-server";
import type { BrandKit } from "@/types";

export async function GET() {
  const user = await getAuthenticatedUser();
  const db = await getDb();

  let brandKit = db.brandKits.find(
    (b) => b.userId === user.id || b.userId === "user-demo-001"
  );
  if (!brandKit) {
    brandKit = {
      id: makeId("bk"),
      userId: user.id,
      name: "My Creator Brand",
      logoText: "CLIPFORGE",
      primaryColor: "#7C3AED",
      secondaryColor: "#06B6D4",
      accentColor: "#A3E635",
      headingFont: "Space Grotesk",
      bodyFont: "Plus Jakarta Sans",
      defaultCaptionPreset: "tiktok",
      watermarkOpacity: 0.8,
      watermarkPosition: "top-right",
      updatedAt: new Date().toISOString(),
    };
    db.brandKits.push(brandKit);
    saveDb(db);
  }

  return NextResponse.json({ brandKit });
}

export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser();
  const db = await getDb();
  const body = (await req.json()) as Partial<BrandKit>;

  const idx = db.brandKits.findIndex(
    (b) => b.userId === user.id || b.userId === "user-demo-001"
  );
  const now = new Date().toISOString();

  if (idx >= 0) {
    db.brandKits[idx] = {
      ...db.brandKits[idx],
      ...body,
      id: db.brandKits[idx].id,
      userId: db.brandKits[idx].userId,
      updatedAt: now,
    };
    saveDb(db);
    return NextResponse.json({ brandKit: db.brandKits[idx] });
  }

  const created: BrandKit = {
    id: makeId("bk"),
    userId: user.id,
    name: body.name || "My Brand Kit",
    logoText: body.logoText || "CLIPFORGE",
    logoUrl: body.logoUrl,
    primaryColor: body.primaryColor || "#7C3AED",
    secondaryColor: body.secondaryColor || "#06B6D4",
    accentColor: body.accentColor || "#A3E635",
    headingFont: body.headingFont || "Space Grotesk",
    bodyFont: body.bodyFont || "Plus Jakarta Sans",
    defaultCaptionPreset: body.defaultCaptionPreset || "tiktok",
    watermarkOpacity: body.watermarkOpacity ?? 0.8,
    watermarkPosition: body.watermarkPosition || "top-right",
    updatedAt: now,
  };
  db.brandKits.push(created);
  saveDb(db);

  return NextResponse.json({ brandKit: created });
}
