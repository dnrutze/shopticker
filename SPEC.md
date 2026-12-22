# SPEC — Shopping list PWA (I1)

## Goal
A shopping list on my iPhone home screen that I can use with one hand in a shop.

## Must-haves
- Add an item by typing a name and confirming.
- Tick / untick an item; ticked items move to the bottom of the list.
- Delete a single item.
- "Clear ticked" button removes all ticked items at once.
- The list survives closing and reopening (localStorage, wrapped in try/catch).
- One-handed layout: button to tick an item is on the right side of the screen, at the bottom there are buttons to add an item, removing an item is done by ticking a delete button at the bottom and then deleting the items
- It should be possible to save a shopping list, load a shopping list, clear the shopping list, there should be named saved lists
- Web app manifest with name and icon; installable via Safari → Share → Add to Home Screen.

## My decisions
- Order of ticked and unticked items is the item with the highest amount at the top
- There should be a confirm button when deleting an item, button stays visible for 5 seconds
- No empty item names are allowed
- There should be no duplicate names
- all items should have a required quantity with a unit, only >0 and only integers
- units of items should only be grams or milliters
- loading a list replaces the current one, an unsaved list is replaced by loading a list
- when saving a list under an existing name, a confirm button should appear for 5 seconds
- 3 lists can be saved, saved lists can be deleted
- default quantity is 1
- an item written with and with a capital letter are considered duplicate

## Constraints
- Plain HTML, CSS and JavaScript; no libraries or build tools.
- localStorage key unique to this app: ShopTicker
  (snake also runs on localhost:8000; same origin = shared storage)

## Out of scope
- Sync between devices, categories, offline caching (service worker), accounts.

## Done when
- a shopping list is be made, then I will save it, I will clear the shopping list and reload a save named shopping list
- 12 items can be added, 5 ticked, the app is swiped away and then closed completely, reopened and the current list is reloaded correctly, the 5 ticked items are at the bottom sorted by quantity, the displayed list is unchanged by the app being swiped away and closed
- I will test if I can tick and untick items, clear and load the shopping list with my right thumb holding the phone in 1 hand without regripping
- Desktop and iPhone show the same behaviour, or the differences are recorded.
- tap target ≥44 pt, I will measure in Forefox Devtools Inspect box size in px
