/** An error whose message can be shown to the player, with the HTTP status to answer with. */
export class ClipError extends Error {
  constructor(
    message: string,
    public status = 400,
    /** A word the page can act on (e.g. "out_of_clips" opens the upgrade pop-up), besides the message. */
    public code?: string,
  ) {
    super(message);
  }
}
