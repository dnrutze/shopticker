# SPEC — Shopping list PWA (I1)

## Goal
A shopping list on my iPhone home screen that I can use with one hand in a shop.

## Must-haves
- Add an item by typing a name and confirming.
- Edit an item's name, amount and unit after adding it; the same rules as for adding apply
  (no empty name, no duplicate, amount 1–5000).
- Tick / untick an item; ticked items move to the bottom of the list.
- Delete an item: tap its name to edit it → tap "Delete" in the edit row at the bottom → a
  Confirm button stays visible for 5 s; nothing is deleted without Confirm (see 69–75).
- "Clear ticked" button removes all ticked items together, after Confirm.
- The list survives closing and reopening (localStorage, wrapped in try/catch). If storage
  fails, the user sees a message that storage failed.
- One-handed layout: the button to tick an item is on the right side of the screen; the
  buttons to add and delete items are at the bottom.
- Input position: the name, quantity and unit inputs are in a bar at the bottom; while
  typing, the bar moves up to sit just above the iOS keyboard. The Add button is at the
  right end of the bar.
- Save, load and clear the shopping list; saved lists have names.
- Web app manifest with name and icons; installable via Safari → Share → Add to Home Screen.
  Claude makes a simple 180×180 PNG apple-touch-icon and the manifest icons.
- After the first visit, the app opens and works without a network connection.
- UI language: English.

## My decisions
- Sort: unticked items first, then ticked items. Inside each group, sort by the number,
  highest first, ignoring the unit; ties are sorted A–Z.
- No empty item names are allowed.
- No duplicate names. Before comparing, spaces at the start and end are removed and double
  spaces become one; then names are compared ignoring case ("Milk", " milk " and "MILK" are
  duplicates). A duplicate is rejected with a message and the existing row is briefly
  highlighted. Names are stored trimmed.
- Every item has a required quantity (integer, 1–5000) and a unit: g, ml or pcs.
- Default quantity is 1 pcs.
- Loading a list replaces the current one, even if the current list is unsaved; if the
  current list is not empty and differs from every saved list, Load needs a 5 s Confirm
  (see 81).
- Clearing the shopping list shows a Confirm button for 5 s; nothing is cleared without
  Confirm.
- When saving a list under an existing name, a Confirm button appears for 5 s.
- Saved list names are unique, ignoring capitals ("Weekly" = "weekly"), max 20 characters.
- Saved lists include the tick state of each item.
- Up to 3 lists can be saved; saved lists can be deleted (see 86). Saving a 4th list under a
  new name is refused (see 83); there is no chooser.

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
- I add 12 items and tick 5, then swipe the app away in the app switcher (one action) and
  reopen it. The current list is unchanged: the ticked items are still ticked, the amounts
  have not changed, the 5 ticked items are at the bottom, and both groups are sorted by the
  sort rule.
- On an iPhone 14 Pro, I can tick and untick items, clear and load the shopping list with my
  right thumb while holding the phone in one hand, without regripping.
- Desktop and iPhone show the same behaviour, or the differences are recorded in NOTES.md.
- Every tap target is ≥ 44 CSS px high and ≥ 44 CSS px wide, measured with the Inspect box
  size in Firefox DevTools responsive mode.
- I open the app once with network, switch on airplane mode in the installed app, then swipe
  the app away and reopen it. It passes when it opens, shows the list and lets me add, tick
  and delete items. Tested in the installed app (home-screen icon), not in a Safari tab.

## Build decisions
1. The detailed save/load/clear rules are those under "My decisions"; the Must-have line only
   names the feature.
2. "Clear ticked" shows a Confirm button for 5 s; nothing is cleared without Confirm.
3. There is no delete mode. An item is deleted from its edit row (see 69–75).
4. Deleting a saved list shows a Confirm button for 5 s (see 86–88).
5. There is no chooser for a 4th list; 83 applies.
6. Saving under an existing name when 3 lists are saved overwrites that list (with the 5 s
   Confirm); the app does not ask which list to delete.
7. Saved-list names are normalised like item names (trimmed, double spaces become one); the
   20-character limit counts after normalising. The name field itself stops at 20 typed
   characters, spaces included, with no message.
8. When editing, an item is never a duplicate of itself ("milk" → "Milk" is allowed).
9. An invalid quantity (0, above 5000, not a whole number) is rejected with a message, not
   corrected. An empty quantity field means the default 1.
10. Ties in the sort (A–Z) ignore case.
11. Save, load, clear and edit controls are at the bottom of the screen (see 18–20).
12. The Enter/Go key on the keyboard adds the item, like the Add button.
13. When a duplicate is rejected, the existing row is scrolled into view, then highlighted.
14. "Clear the shopping list" clears only the current list; saved lists stay.
15. Storage: one localStorage key, ShopTicker, holding one JSON object
    {version, current, saved}; saved lists are checked separately (see 77). If the stored
    current list exists but cannot be read, the unreadable
    text is first copied to the key ShopTicker-backup, the message "Saved list could not be
    read — starting empty." is shown and the app starts with an empty list; ShopTicker is
    not overwritten until the next change (see 23 and 35).
16. Icons: icon-180.png (apple-touch-icon), icon-192.png and icon-512.png (manifest).
17. Settings block at the top of the script: max quantity 5000, confirm time 5 s, max 3 saved
    lists, list name max 20 characters, item name max 40 characters, message time 3 s,
    highlight time 1.5 s, Confirm tap guard 0.8 s (see 47), bottom-part guard 0.5 s (see 80).
18. Bottom area, from top to bottom: message line; action row (empty) · "Clear ticked" ·
    "Lists", or the edit row while editing (see 50), or the Lists panel (see 78); input bar name · quantity · unit (g / ml / pcs) · "Add" at the right end.
19. Edit: tapping an item's name fills the input bar with that item; "Add" becomes "Save",
    and a "Cancel" button appears. The same rules as for adding apply.
20. "Lists" opens the Lists panel at the bottom (see 78): the saved lists (each with "Delete"
    and "Load"), "Clear list", "Close", and a list-name field with "Save".
21. Confirm pattern: the pressed button is replaced by a red "Confirm (5)" that counts down.
    Only one Confirm is active at a time; starting another action cancels the old one.
22. Row display: "Milk — 2 pcs" with a 44 × 44 px tick button (✓) on the right; ticked rows
    are greyed and struck through.
23. Both storage messages ("Storage failed …" and "Saved list could not be read …") stay
    visible until the next successful save.
24. The bottom part (action row or edit row, and the input bar) is moved above the iOS
    keyboard with window.visualViewport (see 65).
25. Icons are made with a small Python script using only the standard library; the script is
    not part of the project. Design: a white cog with 8 clear square teeth and a round hole in
    the centre, on the app's green #2e7d32. Each icon is an opaque full square; the cog stays
    well inside it, so the rounded corners iOS adds never touch it.
26. Overwriting a saved list keeps its original spelling ("Weekly" stays "Weekly" when saved
    again as "weekly").
27. The order of items in the stored data does not matter; the sort is applied on every
    render.
28. Empty saved-list names are not allowed.
29. After a successful Add, the name field and the quantity field are emptied and the cursor
    stays in the name field (on the iPhone the keyboard stays open).
30. The quantity field starts empty and shows a grey placeholder "1"; an empty field means 1.
    Because it is emptied after every successful Add, an old quantity is never reused.
31. After a successful Add, the unit stays as last chosen. After a reload the unit is pcs again.
32. After a rejected Add, the bar keeps what was typed (name, quantity and unit).
33. The quantity field is a text field with a number keypad, not a number field; on the
    iPhone the keypad has no decimal point.
34. The name field accepts at most 40 characters; longer typing or pasting is cut to 40,
    with no message.
35. Message texts:
    - "Please enter a name."
    - "<name> is already on the list." (with the stored spelling of the existing item)
    - "Quantity must be a whole number from 1 to 5000."
    - "Storage failed — changes will not be kept." — only when storage is blocked or saving
      fails.
    - "Saved list could not be read — starting empty." — only when stored data exists but
      cannot be read (see 15).
    - "<name> deleted." (with the stored name of the deleted item, see 71)
    - Lists panel: "Saved as <list>.", "<list> loaded.", "List cleared.",
      "Please enter a list name.", "Your list is empty — nothing to save.",
      "You already have 3 saved lists. Delete one, or use an existing name to replace it.",
      "<list> deleted." (see 82–86)
36. An empty list shows the text "Your list is empty."
37. If any entry in the stored current list is invalid, the whole stored list counts as
    unreadable. Saved lists are checked separately (see 77).
38. A new backup overwrites the previous ShopTicker-backup.
39. The action row has three equal slots: empty · Clear ticked · Lists. The left slot stays
    empty (no Delete button there, see 69); a slot stays blank until its button is built (no
    greyed-out placeholder buttons).
40. A Confirm button counts down once a second (5, 4, 3, 2, 1); after 5 s the button shows
    its normal text again and nothing happens.
41. A pending Confirm is cancelled by ticking or unticking any item, or by tapping Add (the
    Enter/Go key counts as Add). For the Delete Confirm, see 73.
42. When nothing is ticked, "Clear ticked" is greyed out and cannot be tapped; no message.
43. After Clear ticked, the message "3 ticked items cleared." is shown (one item:
    "1 ticked item cleared.").
44. Only the tick button ticks or unticks an item; tapping the name starts editing (see 19
    and 48).
45. Tick button: unticked = white box with a grey border; ticked = green box with a white ✓.
    Screen readers hear "Tick Milk" or "Untick Milk".
46. A ticked or unticked row moves to its place without animation or highlight.
47. Taps on a Confirm button during its first 0.8 s are ignored, so a double tap cannot
    confirm. The 0.8 s is in the settings block.
48. Edit tap target: the whole name area of a row (everything left of the tick button) is one
    button, at least 44 px high. Screen readers hear "Edit Milk".
49. Edit mode fills the name field with the stored name, the quantity field with the stored
    number (not empty) and the unit with the item's unit.
50. While editing, the action row is replaced by the edit row: "Delete" on the left,
    "Editing: Milk" in the middle and "Cancel" on the right (see 69). The input bar keeps its width; "Save" stays at the right
    end. Clear ticked cannot be tapped during an edit.
51. The row being edited has a blue outline.
52. After Save or Cancel the bar returns to add mode: name and quantity empty (grey "1"),
    and the unit returns to what it was before the edit started.
53. The Enter/Go key in edit mode works as Save.
54. A rejected Save stays in edit mode and keeps what was typed; a duplicate highlights the
    other row.
55. After Save, the edited row is scrolled into view at its new place and highlighted for
    1.5 s; no message.
56. Save with nothing changed only leaves edit mode; no message.
57. Ticked items can be edited and stay ticked. Tick buttons keep working during an edit;
    Save does not change an item's tick state.
58. Tapping another item's name while editing switches to that item; unsaved changes are
    dropped. Tapping the same name does nothing.
59. Starting an edit cancels a pending Confirm.
60. A reload during an edit saves nothing; the app opens in add mode.
61. Tapping a name puts the cursor in the quantity field with its value selected (the iPhone
    keyboard opens; see 68). After Save or Cancel the cursor leaves the field and the
    keyboard closes (unlike Add, see 29).
62. (Replaced) There is no delete mode; see 3 and 69–75.
63. A double tap on Cancel must never start or confirm Clear ticked (now part of 80).
64. The page itself does not scroll. The list scrolls in its own area at the top; the action
    row or edit row and the input bar always stay visible at the bottom, except while the
    Lists panel is open: then the panel replaces them (see 78).
65. When the iPhone keyboard is open, the bottom part sits directly above it and the list
    area shrinks to fit. Safari does not resize the page for the keyboard, so this is handled
    explicitly with window.visualViewport. When the keyboard closes, the layout returns to
    normal.
66. After every Add or Save, the added or saved row is visible inside the list area, also when
    the list was empty before and while the keyboard is open.
67. Tapping the quantity field selects its whole value, so typing replaces it. This must also
    work in iOS Safari, where a selection made on focus can be lost when the tap ends.
68. Starting an edit puts the cursor in the quantity field with its value selected, not in the
    name field (replaces the cursor part of 61's earlier wording).
69. The edit row shows "Delete" on the left, "Editing: <name>" in the middle and "Cancel" on
    the right. The normal action row has no Delete button.
70. Delete uses the Confirm pattern: red "Confirm (5)" countdown, 5 s, and the 0.8 s guard
    (see 21, 40 and 47).
71. Confirm deletes only the item being edited, ticked or not, and saves. Editing ends as
    after Save, and the message is "<name> deleted." with the stored name. Unsaved changes in
    the bar are dropped.
72. Without Confirm within 5 s, nothing is deleted. Editing continues and typed changes stay.
73. A pending Delete Confirm is cancelled by Save (also when the Save is rejected), Cancel,
    tapping another name, ticking or unticking, and a reload. Typing in the bar does not
    cancel it.
74. A double tap on Delete or on Confirm never deletes a second item or triggers another
    button (see also 80).
75. After deleting the last item, the list shows "Your list is empty.".
76. Cursor: in Safari on the iPhone, the text cursor was drawn 26 px away from its field after
    switching between the text keyboard (name field) and the number keyboard (quantity
    field). The two keyboards differ in height, so the bar moved 26 px, and Safari drew the
    cursor at the bar's previous position. Three test copies on the iPhone: unchanged (A)
    and redrawing the cursor afterwards (B) showed the fault; keeping the bar still (C)
    fixed it, except after a reload when the number keyboard opened first. Fix: see 93.
77. Storage of saved lists: in ShopTicker, "saved" is a list of {name, items}; items have the
    same form as the current list, ticks included. Data without "saved" or with saved: []
    keeps working. "saved" is checked on its own (an array of at most 3 lists, each with a
    valid, unique name of at most 20 characters and valid items). If only "saved" is
    unreadable, the current list is still loaded, the whole stored text is first copied to
    ShopTicker-backup, saved lists start empty, and the sticky message "Saved lists could not
    be read — a backup was kept." is shown; ShopTicker is not overwritten until the next
    change. If the current list is unreadable, 15 applies.
78. Lists panel: while it is open it replaces the action row (or edit row) and the input bar;
    the message line stays above it and the item list stays visible above. From top to
    bottom: saved lists (A–Z ignoring case, each row "<name> · <n> items", "Delete" and "Load"; "No
    saved lists." when there are none), "Clear list" · "Close", list-name field · "Save" at
    the right end. Opening it ends a running edit like Cancel, cancels a pending Confirm,
    leaves the cursor nowhere (keyboard closed) and empties the list-name field. Tapping an
    item name while it is open closes it and starts the edit. Close cancels a pending Confirm.
79. The panel must fit in about 365 px of visible height (iPhone 14 Pro, keyboard open): its
    name field, "Save" and "Close" visible, with at least one saved-list row above them, also
    with 3 saved lists of 20-character names and their Delete buttons. All its buttons are at
    least 44 × 44.
80. Bottom-part guard: when a tap on a button in the bottom part changes the bottom part
    (action row ↔ edit row ↔ panel), taps on the buttons of the action row, edit row and panel
    are ignored for 0.5 s (its own value in the settings block). It never blocks the input
    bar or the list rows, and tapping an item name does not start it. The separate 0.8 s
    guard on Confirm buttons (47) stays.
81. Load replaces the current list immediately and restores the saved ticks. Exception: if
    the current list is not empty and differs from every saved list in names, quantities or
    units (ticks ignored), "Load" uses the 5 s Confirm pattern. After a Load the panel
    closes, the message is "<list> loaded." and the list is scrolled to the top.
82. Save: an empty list-name → "Please enter a list name."; an empty current list → "Your list
    is empty — nothing to save."; a new name → saved, "Saved as <list>.", the panel stays
    open and the name field is emptied; an existing name (ignoring case) → "Save" uses the
    5 s Confirm pattern, Confirm overwrites and keeps the original spelling (26). Typing in
    the list-name field cancels a pending Confirm (see 87). Enter/Go in the field works as
    Save.
83. Saving a 4th list under a new name is refused with "You already have 3 saved lists. Delete
    one, or use an existing name to replace it." Overwriting an existing name still works with
    3 lists. After a saved list is deleted, a new list can be saved.
84. "Clear list" uses the 5 s Confirm pattern; it is greyed out when the current list is empty.
    Confirm empties the current list (saved lists stay), closes the panel and shows "List
    cleared."
85. Every Confirm button is visibly red (red background, white text), wherever it is: action
    row, edit row and panel.
86. Each saved-list row shows its name, then "Delete", then "Load" on the right, with clear
    space between Delete and Load. Delete uses the Confirm pattern (red, 5 s, 0.8 s guard).
    Confirm deletes only that saved list and saves; the message is "<list> deleted." with the
    stored name; the panel stays open; the current list does not change.
87. Only one Confirm runs at a time. A pending Confirm in the panel is cancelled by Load,
    Save, Clear list, Delete on another list, Close, typing in the list-name field and a
    reload.
88. A double tap on Delete or on its Confirm never deletes a second list and never triggers
    Load, also when the rows move afterwards: deleting a saved list starts the bottom-part
    guard (80).
89. manifest.json: name and short_name "ShopTicker" (the name under the icon), start_url
    "./", scope "./", display "standalone", background_color and theme_color #f4f4f4 (the app
    background), icons icon-192.png and icon-512.png (PNG, purpose "any").
90. The page head links ./manifest.json, ./icon-180.png as apple-touch-icon and
    ./icon-192.png as icon, and has the meta tags apple-mobile-web-app-capable and
    mobile-web-app-capable "yes", apple-mobile-web-app-title "ShopTicker",
    apple-mobile-web-app-status-bar-style "default" and theme-color #f4f4f4.
91. Safe areas apply only in the installed app (started from the home screen). There the
    bottom part keeps at least the home-indicator height (safe-area-inset-bottom) below the
    input bar while the keyboard is closed, and 8 px while it is open; the left and right
    edges keep the safe-area insets. The viewport meta tag needs viewport-fit=cover for this.
    In a normal Safari tab the layout does not change.
92. The keyboard counts as open while the visible height is below 85 % (a value in the
    settings block) of the largest visible height seen in the current orientation. The rule
    does not use window.innerHeight, because in the installed app it shrinks with the
    keyboard. A change of the visible width counts as turning the phone and starts a new
    largest height.
93. While a keyboard is open, the bar stays at the height that fits the text keyboard, also
    above the number keyboard and the unit picker; the gap above the lower number keyboard
    (about 26 px) is accepted. The text-keyboard height (full height minus visible height,
    in px) is stored in localStorage under its own key ShopTicker-keyboard, separately for
    portrait and landscape, so it is known after a restart; the shopping list data is not
    touched. It is updated each time a text field has the keyboard open and the visible
    height has not changed for 0.3 s; the latest value counts. Missing, unreadable and
    impossible values (not a number, below 100 px or above 70 % of the full height) are
    ignored. The bar is never placed lower than the visible area, so a wrong value can only
    leave a gap, never put the bar behind the keyboard. If storage is blocked, the value is
    used until the app closes, without a message. With no keyboard open, the layout does not
    change. Before the text keyboard has been seen once in an orientation, the bar still
    moves once when switching keyboards.
