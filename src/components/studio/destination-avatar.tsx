"use client";

import { useState } from "react";
import { ProviderLogo } from "@/components/providers/provider-logo";
import { PLATFORM_LABEL, PLATFORM_LOGO, type PublishAccount } from "@/lib/api/publishing";

/**
 * A post destination as Settings > Integrations shows it: the connected account's own picture
 * with the platform's official logo on its corner. Without a picture the platform logo stands
 * on its own, so every row still says where the post goes.
 */
export function DestinationAvatar({ account }: { account: PublishAccount }) {
  const [broken, setBroken] = useState(false);
  const logo = PLATFORM_LOGO[account.platform];
  const name = PLATFORM_LABEL[account.platform];
  if (!account.picture_url || broken) {
    return <ProviderLogo slug={logo.slug} color={logo.color} brandColor={logo.brand} name={name} size={40} className="rounded-full" />;
  }
  return (
    <span className="relative inline-flex h-10 w-10 shrink-0">
      {/* Provider CDNs are not in next/image's allow list; the name sits beside it, so it is decorative. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={account.picture_url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-10 w-10 rounded-full border object-cover"
      />
      <span className="absolute -bottom-1 -right-1 rounded-full bg-background p-px shadow-sm">
        <ProviderLogo slug={logo.slug} color={logo.color} brandColor={logo.brand} name={name} size={18} className="rounded-full p-0.5" />
      </span>
    </span>
  );
}

/** The platform's logo and name, for the line under the account name. */
export function PlatformTag({ platform }: { platform: PublishAccount["platform"] }) {
  const logo = PLATFORM_LOGO[platform];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <ProviderLogo slug={logo.slug} color={logo.color} brandColor={logo.brand} name={PLATFORM_LABEL[platform]} size={14} className="p-0 ring-0 bg-transparent" />
      {PLATFORM_LABEL[platform]}
    </span>
  );
}
