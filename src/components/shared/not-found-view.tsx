import Link from "next/link";
import { FileQuestion } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

// Halaman tidak ditemukan dengan huruf dan bentuk yang sama seperti halaman lain
// (pengganti halaman 404 bawaan Next.js).
export function NotFoundView({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-fib-3">
      <EmptyState
        icon={FileQuestion}
        title="Halaman tidak ditemukan"
        description="Alamatnya mungkin salah, atau datanya sudah dihapus."
      />
      <Button asChild className="h-11 px-fib-3">
        <Link href={href}>{label}</Link>
      </Button>
    </div>
  );
}
