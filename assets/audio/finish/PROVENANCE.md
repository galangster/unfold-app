# Finish-the-day sounds

One sound for each land in `src/lib/day-lands.ts`, by its name. Each is 17
seconds long and follows the scene: the sun comes up from 0.3 s, the words come
at 2.6 s, the sun leaves at 4.6 s, it is a star at 7.4 s, and the picture rests
at 9 s. In between, the sound follows what that land draws: a harp string is
heard as it is seen to swing (until the sound fades), a step on the sea as it
lights. What a scene draws once follows `u_told`
(eased, 0.5 to 5 s) and what keeps moving follows `u_t`; the sound follows
whichever is seen.

Made from sums of sines and shaped noise. They contain no samples and no
third-party recordings. Home note D, and only D, E, F sharp, A and B, so they
belong with the sounds of the lamp. Placed around the listener for headphones.

48 kHz stereo AAC, 112 kbit/s. Leveled to -18 LUFS through a filter like a
phone's own speaker, which plays little under about 400 Hz; peaks stay under
-2 dBFS.
