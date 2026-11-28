'use client';

import { SubscriptionBanner as SharedSubscriptionBanner } from '@bengo-hub/shared-ui-lib/subscription';
import { useSubscription } from '@/hooks/use-subscription';
import { BILLING_URL, billingHref } from '@/lib/urls';

export function SubscriptionBanner() {
  const sub = useSubscription();
  // A tenant the platform exempted is never asked to pay, so it never sees a renewal warning.
  if (sub.isSubscriptionExempt) return null;
  return (
    <SharedSubscriptionBanner
      status={sub.status}
      plan={sub.store.plan}
      isExpired={sub.store.isExpired}
      isInGracePeriod={sub.store.isInGracePeriod}
      expiresAt={sub.store.expiresAt}
      gracePeriodEndsAt={sub.store.gracePeriodEndsAt}
      daysUntilExpiry={sub.store.daysUntilExpiry}
      needsSubscription={sub.needsSubscription}
      isPlatformOwner={sub.isPlatformOwner}
      isServiceCharge={sub.isServiceCharge}
      isDemo={sub.isDemo}
      isCommercialTenant={sub.isCommercialTenant}
      isLoading={sub.isLoading}
      isHydrated={sub.store.hydrated}
      // Upgrades and renewals both go to the subscriptions billing page (owner, 2026-11-28).
      upgradeUrl={billingHref({ service: 'marketflow' })}
      billingUrl={BILLING_URL}
    />
  );
}
