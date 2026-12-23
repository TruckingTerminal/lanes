import type { ArticleSource } from "../kit.js";
import yourCompanyPage from "./companies/your-company-page.js";
import numbers from "./reference/numbers.js";
import questions from "./reference/questions.js";
import screensTruck from "./reference/screens-truck.js";
import screensLoads from "./reference/screens-loads.js";
import screensMore from "./reference/screens-more.js";
import screensShell from "./reference/screens-shell.js";
import whoElseIsOutThere from "./reference/who-else-is-out-there.js";
import roadmap from "./reference/roadmap.js";
import feedback from "./reference/feedback.js";

/** Pack W6B's articles (K3, R1, R3, R4, R5, R7, R8, R11, R12, R13), in reading order. */
export const packW6b: ArticleSource[] = [yourCompanyPage, numbers, questions, screensTruck, screensLoads, screensMore, screensShell, whoElseIsOutThere, roadmap, feedback];
