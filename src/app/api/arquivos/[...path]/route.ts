import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { requireSession, AuthError } from "@/lib/auth";

const MIME: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".xml": "application/xml",
};

/** Serve arquivos de data/uploads e fixtures (imagens de produtos, documentos) */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    await requireSession();
    const { path: parts } = await params;
    const relative = parts.join("/");

    // confinamento: apenas dentro de data/uploads ou fixtures
    const allowedRoots = [path.join(process.cwd(), "data", "uploads"), path.join(process.cwd(), "fixtures")];
    const resolved = path.resolve(process.cwd(), relative);
    if (!allowedRoots.some((root) => resolved.startsWith(root + path.sep) || resolved === root)) {
      return NextResponse.json({ error: "Caminho não permitido" }, { status: 403 });
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404 });
    }
    const buffer = fs.readFileSync(resolved);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": MIME[path.extname(resolved).toLowerCase()] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
