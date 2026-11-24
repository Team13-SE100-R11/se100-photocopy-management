"use client";

import { ErrorBlock } from "@/components/feedback/states";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-4">
      <ErrorBlock title="Trang gặp lỗi" onRetry={reset}>
        Có lỗi khi tải trang này. Bạn thử tải lại, nếu vẫn lỗi hãy báo nhân viên hỗ trợ.
      </ErrorBlock>
    </main>
  );
}
