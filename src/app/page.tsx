import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-3xl font-bold">Quản lý tiệm photocopy</h1>
      <p className="text-muted-foreground">SE100 – đang trong giai đoạn dựng khung dự án.</p>
      <Button>Bắt đầu</Button>
    </main>
  );
}
