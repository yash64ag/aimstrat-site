/*
 * What a player can report about a fight the engine read: the same things the owner corrected on
 * the engine's training pages (aim cards, track, phase and aim pages in the engine repository), in
 * player words. Shared by the report form and the owner's review page. "Moving" is never judged, so
 * it is not offered.
 */

export type FeedbackKind = { code: string; label: string };
export type FeedbackGroup = { title: string; kinds: FeedbackKind[] };

export const FEEDBACK_GROUPS: FeedbackGroup[] = [
  {
    title: "This isn't a real fight",
    kinds: [
      { code: "not_enemy", label: "Not a live enemy (an ability, an object, an effect or a body)" },
      { code: "teammate", label: "A teammate, not an enemy" },
      { code: "same", label: "The same enemy again, or their body" },
      { code: "ignore", label: "I wasn't fighting them" },
      { code: "not_my_view", label: "Not my aim (I was watching someone else here)" },
    ],
  },
  {
    title: "The enemy or their head",
    kinds: [
      { code: "wrong_enemy", label: "It followed someone else partway through" },
      { code: "two", label: "Two people were read as one" },
      { code: "head_off", label: "The head was marked in the wrong place" },
    ],
  },
  {
    title: "My aim moves",
    kinds: [
      { code: "move_type", label: "A move has the wrong type (flick, micro adjustment, tracking)" },
      { code: "move_time", label: "A move starts or ends at the wrong time" },
      { code: "move_extra", label: "It shows a move I didn't make" },
      { code: "move_missed", label: "It missed a move I made" },
      { code: "placement", label: "My crosshair placement is read wrong" },
    ],
  },
  {
    title: "The end of the fight",
    kinds: [{ code: "kill", label: "The kill, or when the fight ended, is wrong" }],
  },
  {
    title: "Anything else",
    kinds: [{ code: "other", label: "Something else (say what below)" }],
  },
];

/** A fight the engine didn't find at all, reported at a moment of the video. */
export const MISSED_FIGHT = "missed_fight";
/** Something else wrong at a moment of the video, not tied to one fight (said in the description). */
export const MOMENT_OTHER = "moment_other";
/** What a report at a moment (not about one fight) can be. */
export const MOMENT_KINDS = [MISSED_FIGHT, MOMENT_OTHER];

const LABELS = new Map<string, string>([
  ...FEEDBACK_GROUPS.flatMap((g) => g.kinds.map((k) => [k.code, k.label] as [string, string])),
  [MISSED_FIGHT, "The engine missed a fight here"],
  [MOMENT_OTHER, "Something else was wrong at this moment"],
]);

export const FIGHT_KINDS = FEEDBACK_GROUPS.flatMap((g) => g.kinds.map((k) => k.code));
export const NOT_A_FIGHT_KINDS = FEEDBACK_GROUPS[0].kinds.map((k) => k.code);

export function kindLabel(code: string): string {
  return LABELS.get(code) ?? code;
}

export const DESCRIPTION_MAX = 1000;
