import type { EconomyConfig } from "@lanes/config";
import { article, h2, julia, link, list, p, term } from "../../kit.js";

/**
 * G0, the story behind the world (round story1): before, the night, the ruling, now, and what it means for the player. It
 * is the whole story and the one place that tells all of it; the title, Julia's introduction, her welcome, the School's
 * first step and the Guide each say a sentence or two of the same. It names no year, no culprit and no real body, and its
 * last part says who runs the other companies in each kind of world (population.humansOnly; game.ts openingPopulation).
 */
export default (cfg: EconomyConfig) => {
  const people = cfg.population.humansOnly?.enabled === true;
  return article({
    id: "the-story-so-far",
    section: "start",
    title: "The story so far",
    summary: "What happened to the machines that ran trucking, and why the freight needs people again.",
    level: "game",
    body: [
      p(`This is the story behind LANES. You don't need it to play, but it explains why there's so much freight and so few people to haul it.`),
      h2("Before"),
      p(`For years, machines ran trucking. AI dispatched the loads, planned the routes and drove the trucks. Companies run by people faded away, and the people who knew the business moved on. Julia was one of them. She ran operations for big fleets until a machine took over her desk.`),
      h2("The night", "the-night"),
      p(`Then, one night, a massive hack deleted everything the machines had learned, backups and all. The trucks rolled to a stop wherever they were. Store shelves were empty for a while. Nobody ever found out who did it. People call it ${term("the-wipe")}.`),
      h2("The ruling"),
      p(`After that night, nobody could say the machines were safe. The safety regulators pulled the operating ${term("authority")}, which is a trucking company's license to haul, from every company a machine ran. New authority goes only to companies run by a person. Every truck now answers to a human.`),
      h2("Now"),
      p(`The freight never stopped. Factories, farms, ports and stores still need their loads moved, and there's almost nobody left to haul them. The roads are open, and anyone with a truck and some nerve can start a company. You're one of the first. Julia is one of the few who still remember how the job is done, which is why she's the one teaching you.`),
      julia(`This is why I carry a clipboard. Nobody has ever hacked a clipboard.`),
      h2("What it means for you"),
      p(
        people
          ? `In the shared world, every trucking company belongs to a player, so there's a person behind every truck. In the story, the drivers and dispatchers you hire are people too. They get tired, they get better at the job, and they miss home.`
          : `In the story, a person runs every trucking company, and yours is one of them. The drivers and dispatchers you hire are people too. They get tired, they get better at the job, and they miss home.`,
      ),
      p(
        people
          ? `A test world is your own private place to practice. The other companies in it are the game's own, there to give you some competition.`
          : `The game also runs some companies of its own in this world. They're there to give you some competition.`,
      ),
      h2("Read next"),
      list([`${link("first-week")}: how your own company starts.`, `${link("a-world-of-players")}: who else is out there with you.`]),
    ],
  });
};
