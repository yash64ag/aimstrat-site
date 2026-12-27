/** An error whose message can be shown to the player, with the HTTP status to answer with. */
export class ClipError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
