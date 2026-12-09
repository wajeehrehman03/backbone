import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/server/rate-limit";
import { handle } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase/server";

const body = z.object({
  mode: z.enum(["signin", "signup"]),
  email: z.string().email(),
  password: z.string().min(8).max(200),
  next: z.string().optional(),
});

/** Password auth via the server, so sign-in works even when the browser can't reach Supabase directly. */
export const POST = handle(async (req: Request) => {
  const { mode, email, password, next } = body.parse(await req.json());
  await rateLimit(`auth:${email.toLowerCase()}`, 10, 300);
  const supabase = await supabaseServer();
  if (mode === "signin") {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  const origin = new URL(req.url).origin;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next ?? "/dashboard")}` },
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, confirm: !data.session });
});
