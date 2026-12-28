import { spawnSync } from "node:child_process";

const target = process.argv[2] ?? "all";
const jobs =
  target === "remote"
    ? [{ mode: "remote", project: "remote-to-delivery" }]
    : target === "guest"
      ? [{ mode: "guest", project: "guest-and-tracking" }]
      : [
          { mode: "remote", project: "remote-to-delivery" },
          { mode: "guest", project: "guest-and-tracking" },
        ];

if (target !== "all" && target !== "remote" && target !== "guest") {
  console.error(`Tham số không hợp lệ: "${target}". Chỉ hỗ trợ: remote | guest | all.`);
  process.exit(1);
}

for (const job of jobs) {
  console.log(`\n=== Chạy Playwright project: ${job.project} (E2E_MODE=${job.mode}) ===`);
  const result = spawnSync(
    "npx",
    ["playwright", "test", `--project=${job.project}`],
    {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        E2E_MODE: job.mode,
        NEXT_PUBLIC_USE_MOCK: "true",
        NEXT_PUBLIC_LIVE_MODULES: "",
        NEXT_PUBLIC_SUPABASE_URL: "",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      },
    },
  );
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if ((result.status ?? 1) !== 0) {
    process.exit(result.status ?? 1);
  }
}
