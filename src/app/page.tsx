import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <Link href="/login" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Sign in
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-24 text-center">
        <p className="mb-4 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">
          Reliability gate for company AI assistants
        </p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-display">Your bot shouldn&apos;t fold under pressure.</h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Backbone tests your assistant against your own policy under realistic customer pushback, scores the risk with
          honest uncertainty, and blocks bad releases in CI.
        </p>
        <Link href="/login" className={`${buttonVariants({ size: "lg" })} mt-10`}>
          Get started
        </Link>
      </main>
    </div>
  );
}
