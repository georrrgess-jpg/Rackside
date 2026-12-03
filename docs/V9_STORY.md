# Rackside V9 story: "Last Call"

A warm, low-key noir campaign told in short beats (one or two sentences each) across the whole Career ladder. Data lives in `src/game/story.ts`; presentation in `src/features/story.ts`.

## Premise

- **You** walk into a corner bar at closing time, new in the city, looking for a game. The bar's table belongs to **Velvet**, who teaches instead of playing.
- **Velvet** was once "the city": Harbor Cup every spring, the Championship trophy, half of a famous doubles pair. Ten years ago she lost the Grand Suite Final at the Gilded Hotel to her old partner on one bank shot and never played a match again.
- **Esme** (the Gilded Hotel's signature rival, "the toughest all-round player in town") has not lost the Grand Suite Final since. Every year she sends a gold card, *LAST CALL. THE GILDED HOTEL.*, hoping Velvet will come back.
- The thread: the gold cards, the slow reveal of Velvet's past through the rivals who knew her, Esme appearing in person on the night ferry, and Velvet finally walking into the Gilded with you.

## Chapters

| # | Chapter | Rooms | Turn |
| --- | --- | --- | --- |
| 1 | Last Call | Neighborhood | Velvet takes you on. Beat Mia and Jay; a gold card is tucked in the bar mirror. |
| 2 | Small Rooms | Maple Rec, Rooftop, Corner Diner | The city starts to notice. Noor can't wait you out. |
| 3 | Salt and Lanes | Harbor, Bowling Annex, Vinyl Room | Ines: "You play like her." First hint that Velvet used to be the city. |
| 4 | The Champion | Championship, Brickworks, Night Market | Rook, the city champion, warns you there's always the Gilded, always Esme. |
| 5 | Neon and Dusk | Skyline Arcade, Sunset Motel, Rainline | A second gold card, with your name on it. After Rainline, Velvet tells the story of the final. |
| 6 | Quiet Rooms | Glasshouse, Cedar Lodge, Meridian | You beat players Velvet once lost to. She's proud. |
| 7 | The Crown | Crown Room, Marble Gallery, Ember Theater | Cass: the Crown was the final room until Esme. "Go finish what Velvet started." |
| 8 | After Midnight | Aurora Club, Seabreak Ferry | Esme at the ferry rail: "Come to the Grand Suite. And bring her." |
| 9 | The Gilded Hotel | The Gilded Hotel | Velvet comes. Celeste, Dorian, then Esme; the Grand Suite Final (best of three). Esme: every card was for Velvet. "I know. I kept them all." |
| 10 | House Lights | Neighborhood | Back at the corner bar. Thursday doubles: you and Velvet. "Last call. Nobody leaves." |

Side stories (cups, District Tours, Ranked placement, Gold and Master tiers) colour each chapter without gating it.

## Rules

- Every trigger reads existing save facts: tutorial finished, first win, venue open (XP gate), rival beaten, cup won, Tour stops all played, Ranked placement / tier.
- A chapter's opening beat plays before anything else in it; beats play once, in story order, and are recorded in `ext.story`.
- Saves from before V9 are caught up silently and get a single "story so far" recap scene instead of dozens of scenes.
- `nextObjective(save)` turns the next unmet beat of the current chapter into one routable action (rival, visit, cup, Tour, Ranked, or "watch the waiting scene"), shown on the Home story card and in the journal.
