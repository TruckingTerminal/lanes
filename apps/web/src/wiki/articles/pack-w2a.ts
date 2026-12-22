import type { ArticleSource } from "../kit.js";
import firstWeek from "./start/first-week.js";
import worlds from "./start/worlds.js";
import theScreen from "./start/the-screen.js";
import homeHub from "./start/home-hub.js";
import firstLoad from "./start/first-load.js";
import loadBoard from "./market/load-board.js";
import bookNow from "./market/book-now.js";
import bidding from "./market/bidding.js";
import breakEven from "./market/break-even.js";

/** Pack W2A: getting started (G1–G5) and the first articles on loads and the market (M1–M4), in the outline's order. */
const W2A: ArticleSource[] = [firstWeek, worlds, theScreen, homeHub, firstLoad, loadBoard, bookNow, bidding, breakEven];
export default W2A;
