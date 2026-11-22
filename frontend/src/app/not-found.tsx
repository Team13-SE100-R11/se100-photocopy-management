import { Home, SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyBlock } from "@/components/feedback/states";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-4">
      <EmptyBlock
        icon={SearchX}
        title="Không tìm thấy trang"
        action={
          <Link href="/" className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-primary to-violet-600 px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30">
            <Home className="size-4" />
            Về trang chủ
          </Link>
        }
      >
        Đường dẫn bạn mở không tồn tại hoặc đã được chuyển đi nơi khác.
      </EmptyBlock>
    </main>
  );
}
