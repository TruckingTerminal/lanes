import type { ArticleSource } from "../kit.js";
import managers from "./staff/managers.js";
import hiringAndKeeping from "./staff/hiring-and-keeping.js";
import autoStaff from "./staff/auto-staff.js";
import safetyRecord from "./safety/safety-record.js";
import inspections from "./safety/inspections.js";
import reviewsAndRatings from "./safety/reviews-and-ratings.js";
import crashes from "./safety/crashes.js";
import shutdowns from "./safety/shutdowns.js";
import howYouRun from "./safety/how-you-run.js";
import reputation from "./safety/reputation.js";
import runningABigFleet from "./strategy/running-a-big-fleet.js";

/** Pack W4B: people (P4 to P6), safety and the law (L1 to L7) and running a big fleet (S8). */
const pack: ArticleSource[] = [managers, hiringAndKeeping, autoStaff, safetyRecord, inspections, reviewsAndRatings, crashes, shutdowns, howYouRun, reputation, runningABigFleet];
export default pack;
