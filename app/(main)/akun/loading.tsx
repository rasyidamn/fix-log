import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Skeleton className="h-12 w-1/3" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
