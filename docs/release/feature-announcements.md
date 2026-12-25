# Feature announcements

Owner decision: September 14, 2026. The four pages of that version were taken out on December 25, 2026; the pop-up stays for the next big update.

Include every major new feature in the existing announcement popup. Group related improvements into one page. Minor corrections need no page.

Add each feature to `FEATURE_ANNOUNCEMENT_CATALOG` in `src/lib/feature-announcements.ts`. Give it a permanent ID. Never reuse an ID, including those in `RETIRED_ANNOUNCEMENT_IDS`. Every reader gets every page, so announce only what everyone can use.

The popup shows one feature per page, a page count when there is more than one, Next, and final Done. Users can close it at any point. Closing dismisses the remaining pages. With no pages it never opens. New readers meet the Today tour instead.

Keep entries available for users who skip app versions, and take them out when they are no longer news.

Keep copy short and explain where to find the feature.

Before release, test skipped updates, dismissal, and large text. Verify the actual native popup and its controls.
