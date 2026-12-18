import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/http";
import { createFirebaseSession, firebaseUser, verifyFirebaseToken } from "@/lib/auth/firebase";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Bad origin." }, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("idToken" in body) || typeof body.idToken !== "string" || !body.idToken.trim()) {
    return NextResponse.json({ error: "Missing sign-in token." }, { status: 400 });
  }
  const headers = { "Cache-Control": "no-store" };
  let claims;
  try {
    claims = await verifyFirebaseToken(body.idToken);
  } catch {
    return NextResponse.json({ error: "Couldn’t verify your sign-in. Please try again." }, { status: 401, headers });
  }
  if (!claims.email || !claims.email_verified) {
    return NextResponse.json({ code: "EMAIL_UNVERIFIED", error: "Verify your email before continuing." }, { status: 403, headers });
  }
  try {
    const user = await firebaseUser(claims);
    await createFirebaseSession(user);
    return NextResponse.json(user, { headers });
  } catch {
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again later." }, { status: 503, headers });
  }
}
