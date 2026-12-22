import type { ArticleSource } from "../kit.js";
import placesAndCommodities from "./market/places-and-commodities.js";
import deliveryWindows from "./market/delivery-windows.js";
import docksAndDetention from "./market/docks-and-detention.js";
import aTrip from "./trucks/a-trip.js";
import hoursAndNights from "./trucks/hours-and-nights.js";
import youVsYourDispatcher from "./dispatcher/you-vs-your-dispatcher.js";
import standingOrders from "./dispatcher/standing-orders.js";
import gettingPaid from "./money/getting-paid.js";

/** Pack W2B's articles (M5, M6, M7, O1, O2, D1, D2, F2), in reading order. */
export const packW2b: ArticleSource[] = [placesAndCommodities, deliveryWindows, docksAndDetention, aTrip, hoursAndNights, youVsYourDispatcher, standingOrders, gettingPaid];
