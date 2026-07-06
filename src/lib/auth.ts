import { createHmac, scryptSync, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { Role, Permission } from "./rbac";
import { hasPermission } from "./rbac";

const SECRET = process.env.SESSION_SECRET || "zoo-ai-dev-secret-change-in-production";
const COOKIE_NAME = "zoo_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12h

export type Session = {
  userId: number;
  name: string;
  email: string;
  role: Role;
  expiresAt: number;
};

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}

export function encodeSession(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(token: string | undefined): Session | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (session.expiresAt < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return decodeSession(store.get(COOKIE_NAME)?.value);
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new AuthError("Não autenticado", 401);
  return session;
}

export async function requirePermission(permission: Permission): Promise<Session> {
  const session = await requireSession();
  if (!hasPermission(session.role, permission)) {
    throw new AuthError("Sem permissão para esta ação", 403);
  }
  return session;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64).toString("hex");
  return timingSafeEqual(Buffer.from(hash), Buffer.from(candidate));
}

export async function authenticate(email: string, password: string): Promise<Session | null> {
  const user = db.select().from(users).where(eq(users.email, email)).get();
  if (!user || user.status !== "ativo") return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
}

export const SESSION_COOKIE = COOKIE_NAME;
