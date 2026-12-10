import { CardSkeleton, TableRowSkeleton } from "@/components/ui/SkeletonLoaders";

export default function StudentPortalLoading() {
  return (
    <div className="min-h-screen bg-background p-6 lg:p-10 space-y-6" aria-busy="true" aria-label="Loading Student Portal">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
      <div className="space-y-3">
        <TableRowSkeleton />
        <TableRowSkeleton />
        <TableRowSkeleton />
      </div>
    </div>
  );
}
