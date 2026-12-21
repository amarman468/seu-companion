import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function assertUnquotedDatabaseUrls() {
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    const val = process.env[name];
    if (!val) continue;
    const trimmed = val.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      console.error(
        `[vercel-build] ${name} is wrapped in literal quotes. Remove surrounding quotes in Vercel Environment Variables.`
      );
      process.exit(1);
    }
  }
}

function runCli(packageEntry, args) {
  const result = spawnSync(process.execPath, [require.resolve(packageEntry), ...args], {
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  assertUnquotedDatabaseUrls();
}

// Always regenerate Prisma Client so cached node_modules cannot serve a stale client.
runCli("prisma/build/index.js", ["generate"]);

// Build Next.js BEFORE applying production migrations so a failed build never mutates prod DB.
runCli("next/dist/bin/next", ["build"]);

if (process.env.VERCEL_ENV === "production") {
  runCli("prisma/build/index.js", ["migrate", "deploy"]);
}
