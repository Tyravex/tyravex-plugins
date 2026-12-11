import type { NativeMarketplacePlugin } from "@shared/types";
import { UserLastSeenPluginCard } from "./runtime/components/UserLastSeenPluginCard";
export function MarketplaceCard({plugin}:{plugin:NativeMarketplacePlugin}) {
  return <UserLastSeenPluginCard publication={plugin}/>;
}
