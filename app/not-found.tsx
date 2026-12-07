import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-4 py-8 pt-safe pb-safe text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-text-secondary text-sm sm:text-base">That page may have moved or is no longer available.</p>
      <Link href="/" className="inline-flex items-center justify-center min-h-10 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white">Go to home</Link>
    </main>
  );
}
