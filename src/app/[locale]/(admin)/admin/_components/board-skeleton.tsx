import { Skeleton } from "@/components/ui/skeleton";
import {
  boardClassName,
  boardStatuses,
  columnClassName,
} from "../_utils/operations-board.utils";

export function BoardSkeleton() {
  return (
    <div aria-busy="true" className={boardClassName}>
      {boardStatuses.map((status) => (
        <div key={status} className={columnClassName}>
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="mt-3 h-36 rounded-xl" />
          <Skeleton className="mt-2.5 h-36 rounded-xl" />
        </div>
      ))}
    </div>
  );
}
