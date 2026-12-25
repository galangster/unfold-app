export type SuccessCueEventType =
  | "first-devotional-revealed"
  | "day-completed";

export const SUCCESS_CUE_SOURCES: Record<SuccessCueEventType, number> = {
  "first-devotional-revealed": require("../../assets/audio/success-cues/first-devotional.wav"),
  "day-completed": require("../../assets/audio/success-cues/day-complete.wav"),
};
