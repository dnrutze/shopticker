# SPEC — Shopping list PWA (I1)

## Goal
A shopping list on my iPhone home screen that I can use with one hand in a shop.

## Must-haves
- Add an item by typing a name and confirming.
- Tick / untick an item; ticked items move to the bottom of the list.
- Delete items: tap "Delete" at the bottom → tap items to mark them → tap "Delete selected"
  → a Confirm button stays visible for 5 s; nothing is deleted without Confirm.
- "Clear ticked" button removes all ticked items at once.
- The list survives closing and reopening (localStorage, wrapped in try/catch).
- One-handed layout: the button to tick an item is on the right side of the screen; the
  buttons to add and delete items are at the bottom.
- Save, load and clear the shopping list; saved lists have names.
- Web app manifest with name and icon; installable via Safari → Share → Add to Home Screen.
- After the first visit, the app opens and works without a network connection.

## My decisions
- Sort: unticked items first, then ticked items. Inside each group, sort by the number,
  highest first, ignoring the unit; ties are sorted A–Z.
- No empty item names are allowed.
- No duplicate names. Before comparing, spaces at the start and end are removed and double
  spaces become one; then names are compared ignoring case ("Milk", " milk " and "MILK" are
  duplicates). A duplicate is rejected with a message and the existing row is briefly
  highlighted. Names are stored trimmed.
- Every item has a required quantity (integer > 0) and a unit: g, ml or pcs.
- Default quantity is 1 pcs.
- Loading a list replaces the current one, even if the current list is unsaved.
- When saving a list under an existing name, a Confirm button appears for 5 s.
- Up to 3 lists can be saved; saved lists can be deleted.

## Constraints
- Plain HTML, CSS and JavaScript; no libraries or build tools.
- localStorage key unique to this app: ShopTicker
  (snake also runs on localhost:8000; same origin = shared storage)
- Hosted on GitHub Pages (HTTPS).
- The service worker (`sw.js`, relative paths) caches only the app's own files; when a new
  version is deployed, the cache name changes. It is the last build step.

## Out of scope
- Sync between devices, categories, accounts.

## Done when
- I make a shopping list, save it under a name, clear the shopping list, and load the saved
  list by its name.
- I add 12 items and tick 5, then swipe the app away (closed) and reopen it. The current list
  is unchanged: the 5 ticked items are at the bottom, both groups sorted by the sort rule.
- I can tick and untick items, clear and load the shopping list with my right thumb while
  holding the phone in one hand, without regripping.
- Desktop and iPhone show the same behaviour, or the differences are recorded.
- Tap targets are ≥ 44 CSS px (≈ 44 pt on iPhone), measured with the Inspect box size in
  Firefox DevTools responsive mode.
- I open the app once with network, switch on airplane mode in the installed app, then swipe
  the app away and reopen it. It passes when it opens, shows the list and lets me add, tick
  and delete items.

## Open questions
- What happens when saving a 4th list while 3 are already saved?
- Rules for list names (empty, duplicates ignoring case, max length)?
- Are tick states saved with a list?
- Can an item's name, quantity or unit be edited after adding it?
- Where are the name, quantity and unit inputs when the iOS keyboard is open?
- Storage layout under `ShopTicker`, and what the user sees if localStorage fails?
- Maximum quantity?
- Who makes the 180×180 PNG apple-touch-icon (iOS ignores the manifest icon)?
- UI language (English or German)?
- Which iPhone model is used for the one-hand test?
- Where are differences between desktop and iPhone recorded?
