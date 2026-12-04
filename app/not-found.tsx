import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-text-secondary">That page may have moved or is no longer available.</p>
      <Link href="/" className="rounded-xl bg-primary px-4 py-2 font-medium text-white">Go to home</Link>
    </main>
  );
}
