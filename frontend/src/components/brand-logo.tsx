import Image from "next/image";
import { cn } from "@/lib/utils";

/** Logo Printora. `compact` chỉ hiện biểu tượng (chỗ hẹp). Cỡ đổi bằng class chiều cao. */
export function BrandLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return compact ? (
    <Image src="/brand/printora-mark.png" alt="Printora" width={256} height={256} className={cn("h-9 w-auto", className)} />
  ) : (
    <Image src="/brand/printora-logo.png" alt="Printora" width={720} height={240} loading="eager" className={cn("h-10 w-auto", className)} />
  );
}
