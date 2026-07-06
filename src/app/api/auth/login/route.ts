import { NextRequest, NextResponse } from "next/server";
import { authenticate, encodeSession, SESSION_COOKIE } from "@/lib/auth";
import { audit } from "@/core/audit";

export async function POST(request: NextRequest) {
  const { email, password } = await request.json().catch(() => ({}));
  if (!email || !password) {
    return NextResponse.json({ error: "Informe e-mail e senha" }, { status: 400 });
  }
  const session = await authenticate(email, password);
  if (!session) {
    return NextResponse.json({ error: "E-mail ou senha inválidos" }, { status: 401 });
  }
  audit({ userId: session.userId, userName: session.name, action: "auth.login", entityType: "usuario", entityId: session.userId });

  const response = NextResponse.json({ ok: true, name: session.name, role: session.role });
  response.cookies.set(SESSION_COOKIE, encodeSession(session), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
