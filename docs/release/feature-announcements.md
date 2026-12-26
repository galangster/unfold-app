# Feature announcements

Owner decision: September 14, 2026. The four pages of that version were taken out on December 25, 2026; the pop-up stays for the next big update.

## The welcome to the new Unfold

Everyone who updates from an earlier version, and had finished the tour of Today there, gets `src/app/whats-new.tsx` once, when Today is open and nothing is playing. It has an opening, the lamp, one chapter for each place, and an ending. `src/lib/whats-new.ts` holds the chapters: take one out of `WELCOME_CHAPTERS` and the rest go on without it, and with none left there is no welcome. The companion's chapter begins with choosing its shape: without `first` on that chapter it goes straight to what can be asked. The words have to match what the version holds and what every reader can do, and say so where something needs Premium, so read them against the build before it is submitted. Finishing or closing it, or "Not now", settles `WELCOME_ID`. It can be seen again under Support in Settings, by asking the companion what is new, or at `unfold://whats-new`. The pop-up below waits until the welcome is settled.

## The pop-up

Include every major new feature in the existing announcement popup. Group related improvements into one page. Minor corrections need no page.

Add each feature to `FEATURE_ANNOUNCEMENT_CATALOG` in `src/lib/feature-announcements.ts`. Give it a permanent ID. Never reuse an ID, including those in `RETIRED_ANNOUNCEMENT_IDS`. Every reader gets every page, so announce only what everyone can use.

The popup shows one feature per page, a page count when there is more than one, Next, and final Done. Users can close it at any point. Closing dismisses the remaining pages. With no pages it never opens. New readers meet the Today tour instead.

Keep entries available for users who skip app versions, and take them out when they are no longer news.

Keep copy short and explain where to find the feature.

Before release, test skipped updates, dismissal, and large text. Verify the actual native popup and its controls.
