import stubResult from "../../../fixtures/stub_result.json";

/**
 * The stub result: the engine's one real sample fight (fixtures/sample_fight.json) in the clip
 * envelope, with the issue ranking that fight gives (its flick stopped short of the head: slightly
 * on x, clearly on y). worker/stub_worker.py returns the same file.
 */
export const SAMPLE_RESULT: unknown = stubResult;
