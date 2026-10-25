import { NotFoundView } from "@/components/shared/not-found-view";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center bg-background p-fib-3">
      <div className="w-full max-w-md">
        <NotFoundView href="/" label="Ke halaman utama" />
      </div>
    </main>
  );
}
