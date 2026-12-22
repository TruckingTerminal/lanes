import type { JSX } from "preact";
import { Btn } from "../ui/bits.js";
import { lessonById } from "./catalog.js";
import { takeLesson } from "./run.js";
import { SCHOOL } from "./words.js";

/**
 * "Take the lesson": a door any screen can put beside its own explanation. It starts the named lesson from where the player
 * is, and Leave brings them back. Nothing for an id the school doesn't hold.
 */
export function TakeLesson({ id }: { id: string }): JSX.Element | null {
  if (!lessonById(id)) return null;
  return (
    <Btn sm ghost class="takelesson" help="school.take" onClick={() => void takeLesson(id)}>
      {SCHOOL.take}
    </Btn>
  );
}
