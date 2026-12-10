import { Wrench } from "lucide-react";

/** Halaman tanpa sidebar: login dan ganti password wajib. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-sm">
          <Wrench className="size-4.5" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-lg font-semibold tracking-tight">FixLog</span>
          <span className="text-xs text-muted-foreground">Wiki & SOP IT Support</span>
        </span>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
