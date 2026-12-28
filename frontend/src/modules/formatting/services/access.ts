import "server-only";
import { aiConfig } from "./agent-client";
import { SAMPLE_PLAN } from "./engine";

/** Trợ lý dùng được khi đã có key; chạy ở máy chưa có key thì dùng đề xuất theo mẫu */
export const assistantEnabled = () => SAMPLE_PLAN || Boolean(aiConfig()) || !process.env.VERCEL;
