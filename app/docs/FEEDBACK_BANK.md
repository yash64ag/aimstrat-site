# Feedback bank: misread reports from players, and training on them

Players tell us where the engine got a fight wrong. The owner checks each report; only approved
reports, from players who allow training use, are handed to the engine's training step. Nothing
trains the engine without the owner's approval.

## What a player can report

On a clip's page, and in each clip of a report, under the fight's details: **⚑ Report a misread**.
The player ticks what was wrong and says what really happened. The choices are the issue types from
the owner's training pages (`src/lib/feedback-kinds.ts`):

| Group | Choices |
|---|---|
| This isn't a real fight | not a live enemy (an ability, an object, an effect, a body) · a teammate · the same enemy again or their body · an enemy I wasn't fighting · not my aim (watching someone else) |
| The enemy or their head | it followed someone else partway · two people read as one · the head was marked in the wrong place |
| My aim moves | a move has the wrong type · a move starts or ends at the wrong time · a move I didn't make · a move I made was missed · my crosshair placement was read wrong |
| The end of the fight | the kill, or when the fight ended, is wrong |
| Anything else | something else (a description is then required) |

Under the timeline: **Did your analysis misread something? Report a problem here.** It opens at the
video's current moment and offers:

- each fight under the playhead (the checklist above: a falsely flagged enemy is "not a live enemy");
- **a fight is missing here** (`missed_fight`);
- **something else** at this moment (`moment_other`).

The last two need a description.

A reported fight shows ⚑ on its tab. The form offers to turn on training use if it's off.

## What is stored

Table `fight_report`: the player, the clip, the fight (its `fight_id`, its number in the clip, and
a copy of the fight as the engine sent it), the moment (`from_s`–`to_s`), the ticked kinds, the
description (up to 1,000 characters), the engine version, the status (`new`, `approved`,
`rejected`) and when it was reviewed. Deleting the clip or the account deletes its reports.

## Reviewing (owner)

`/admin/feedback` (also linked from `/admin`): tabs To review / Approved / Rejected. Each report
shows the video at that moment, what was ticked and what the player wrote. **Approve for training**
is greyed out when the player doesn't allow training use, or the video is gone. A report can be
moved back to review.

## Consent and keeping videos

- Training use is the one setting in Settings (off unless the player turns it on).
- It is checked again when points are exported: turning it off takes the player's reports out of
  training straight away, even approved ones.
- A clip's video is normally deleted after 30 days. It is kept longer while one of its reports is
  waiting or approved **and** the player allows training use. Rejecting the report, turning training
  use off, or deleting the clip ends that; the daily clean-up then deletes the video.
- The privacy page says this.

## Getting the approved points

The **Download approved training points (JSON)** link on the bank page, or
`GET /api/worker/training-points` with the worker token (for a training job on Modal):

```json
{
  "points": [
    {
      "report_id": "…",
      "approved_at": "2026-12-27T10:00:00.000Z",
      "clip_id": "…",
      "video_url": "https://…signed link, valid for 24 hours…",
      "engine_version": "2026.12.26-22516d7",
      "fight_id": "f3",
      "fight_index": 3,
      "from_s": 4.62,
      "to_s": 5.27,
      "kinds": ["not_enemy"],
      "description": "That was a Sova recon dart.",
      "fight": { "…the fight as the engine sent it…": "" }
    }
  ]
}
```

A report at a moment of the video (not about one fight) has `fight_id`, `fight_index` and `fight` as
`null`, and `from_s` = `to_s` = the moment. Its `kinds` is `["missed_fight"]` for a fight the engine
didn't find, or `["moment_other"]` for something else wrong there (the description says what).

## Still to build: the training step (engine repo)

A player's words aren't exact labels (where the head really was, where a move really started). The
plan is to turn approved points into a queue in the owner's existing training pages, already
filled in with the player's choices and description, so the owner fixes the labels there in a
minute each. Then retrain on Modal:

- "This isn't a real fight" → examples of what isn't an enemy, for the fight finder and detector.
- "The enemy or their head" → corrected boxes and head marks.
- "My aim moves" → corrected moves for the move classifier.
- "The end of the fight" → kill and end-of-fight timing.

**Cost:** retraining uses GPU time on Modal (roughly a dollar per GPU hour; check Modal's prices
first). The owner decides when there are enough approved points to be worth a run.
