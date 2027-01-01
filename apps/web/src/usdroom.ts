import { assetPriceUsd, itemPriceUsd, tokenLive, type Company, type ItemKind, type World } from "@lanes/engine";
import { usd } from "./format.js";

/**
 * Before launch a company may spend so many dollars (token.catalogue.usdWindow: capUsdPerMc on the catalogue's items,
 * assets.capUsdPerMc on trucks, trailers, facilities and businesses). Why a dollar price is over what is left of it, by the
 * engine's own counts (Company.usdSpentBeta and usdSpentBetaAssets, which items.ts buyItem and payAssetUsd check); null when
 * it isn't, or there is no limit.
 */
const over = (price: number, cap: number | null, spent: number): string | null =>
  cap !== null && spent + price > cap + 1e-9 ? `It costs ${usd(price)}, and you have ${usd(Math.max(0, cap - spent))} left to spend in dollars before launch.` : null;

/** A catalogue item: a yard, trailer spaces, equipment. */
export const itemUsdShut = (w: World, c: Company, item: ItemKind): string | null => (tokenLive(w) ? null : over(itemPriceUsd(w, item), w.cfg.token.catalogue.usdWindow.capUsdPerMc, c.usdSpentBeta));

/** A truck, trailer, facility or business priced `priceFd` in FD. */
export const assetUsdShut = (w: World, c: Company, priceFd: number): string | null => (tokenLive(w) ? null : over(assetPriceUsd(w, priceFd), w.cfg.token.catalogue.usdWindow.assets.capUsdPerMc, c.usdSpentBetaAssets));
