import { Badge } from "./ui";
import {
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_COLORS,
  BATCH_STATUS_LABELS,
  BATCH_STATUS_COLORS,
} from "@/lib/constants";
import type { ProductStatus, BatchStatus } from "@/db/schema";

export function ProductStatusBadge({ status }: { status: string }) {
  const s = status as ProductStatus;
  return <Badge className={PRODUCT_STATUS_COLORS[s] ?? "bg-slate-100 text-slate-700"}>{PRODUCT_STATUS_LABELS[s] ?? status}</Badge>;
}

export function BatchStatusBadge({ status }: { status: string }) {
  const s = status as BatchStatus;
  return <Badge className={BATCH_STATUS_COLORS[s] ?? "bg-slate-100 text-slate-700"}>{BATCH_STATUS_LABELS[s] ?? status}</Badge>;
}
