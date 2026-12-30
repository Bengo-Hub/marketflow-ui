import Link from "next/link";
import { PenLine } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** Opens a new ad request with this text in the box. Opening costs nothing. */
export function UseInAd({ orgSlug, brief }: { orgSlug: string; brief: string }) {
  return (
    <Link href={`/${orgSlug}/team?brief=${encodeURIComponent(brief)}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "shrink-0" })}>
      <PenLine /> Use in a new ad
    </Link>
  );
}
