import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function runCli(packageEntry, args) {
  const result = spawnSync(process.execPath, [require.resolve(packageEntry), ...args], {
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  runCli("prisma/build/index.js", ["migrate", "deploy"]);
}

runCli("next/dist/bin/next", ["build"]);
