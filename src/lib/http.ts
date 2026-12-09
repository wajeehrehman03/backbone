import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/lib/auth";

/** Wraps a route handler: maps HttpError/ZodError to JSON responses and never leaks internals. */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
      if (err instanceof ZodError) {
        return NextResponse.json({ error: "Invalid request", issues: err.issues }, { status: 400 });
      }
      console.error("[api]", err instanceof Error ? err.message : "unknown error");
      return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }
  };
}

export type Ctx<P extends Record<string, string> = { id: string }> = { params: Promise<P> };
