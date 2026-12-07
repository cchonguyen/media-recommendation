# Design profile: Media Recommendation Tracker

## Identity
- Accent: `azure`.
- Density: `compact` by default, with a Compact/Comfortable toggle in the status strip saved per device.
- Voice warmth: `plain`.
- Theme: dark first, follows the device. No `theme-lock`.
- Display face: Newsreader through `--font-display` (kit default, restated in `app-css.ts`), set bold at display size (600, italics 700). Loaded on the private app only.
- Colour identity: azure stays. The 2026-12-07 playbook refresh changed structure, corners, fills, anchors and motion only, not the palette (Charlie rejected a palette swap on another site the same day). The proposed Orange family is not adopted.
- Anchors: every row and card leads with its poster or cover art (`Cover`). While enrichment is pending it shows a skeleton; with no art it shows a media-type tile.
- Motion: kit defaults (button lift and press, menu pop, toast rise, row hover fill, art zoom 4%), plus save flash after an in-place edit and an arrival glow on items new since the last sweep. All off under reduced motion.

## States
| State | Icon | Tone |
| --- | --- | --- |
| Pending enrichment | `clock` | mid |
| Failed enrichment | `alert-circle` | bad |
| Failed count zero | none | neutral |
| Status: Backlog | `clock` | neutral |
| Status: Up Next | `list-ordered` | mid |
| Status: Active | `play` | mid |
| Status: Paused | `pause` | warn |
| Status: Completed | `check` | good |
| Status: Abandoned | `x` | bad |
| Status: Archived | `archive` | neutral |
| Media type: Movie | `film` | neutral |
| Media type: TV | `tv` | neutral |
| Media type: Book | `book-open` | neutral |
| Media type: Game | `gamepad-2` | neutral |
| Media type: Podcast | `mic` | neutral |
| Media type: One-Off | `bookmark` | neutral |

## Departures
- (a) Four destinations plus a Library pill sub-nav, because the kit allows at most five and the app has nine screens.
- (b) The list editor is a dedicated route, not master-detail, because it is a full-page editor.
- (c) No web fonts on `/share/:slug`, because its CSP is `default-src 'none'` and is asserted by test.
- (d) Existing Title Case button labels from `SYSTEM_SPEC.md` 5.4 stay, because the owner named them.
- (e) Archive keeps a confirming Dialog, because the API can only restore an archived row to Backlog.
- (f) Tables stay dense inside a scroll box, because the data is tabular.
- (g) Kit CSS is copied into a generated TS module, because a Worker cannot read files at run time (the drift test guards it).
- (h) One primary button per view, so Sweep and Backup are plain buttons.
- (i) No colour bands. The Active section on Now & Next is a solid `mid` block (the azure mid-tone) instead, because the band colours would replace the app's azure identity.
