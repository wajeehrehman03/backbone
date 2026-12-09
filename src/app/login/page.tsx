import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Card } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-8">
        <Link href="/" className="flex justify-center">
          <Logo className="text-lg" />
        </Link>
        <Card className="p-6 sm:p-8">
          <h1 className="mb-1 text-xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mb-6 text-sm text-muted">Sign in to test your assistant against your policy.</p>
          <Suspense>
            <LoginForm />
          </Suspense>
        </Card>
      </div>
    </main>
  );
}
