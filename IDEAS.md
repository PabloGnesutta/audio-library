`[x]` = done (date, commit), `[ ]` = open. Last checked against the code: 2026-12-31.


TOP PRIORITY:


- [x] Make bookmarks not only have a label, but also a text area to fill, so one can take notes, and expand beyond a simple label. That text should be searchable along the label, so when a user searches bookmarks, it searches by label and also by content. _(2026-08-31, adb24f8)_

- [x] Follow-up of the above is to wire the speech recognition API for the note taking. One can take the scaffolding from the fridge-track repository, which lives in the same parent directory as this. _(2026-08-31, adb24f8)_

- [x] Sort by name/duration in each folder (preserved per device?) Should sort be done on frontend or backend? _(2026-12-31. Decided: on the frontend, since the folder's files are already loaded, and saved in `localStorage`, so each device keeps its own order. It is one choice for all folders, not one per folder.)_



LESS PRIORITY:


Playback & listening experience:

- [x] Keyboard shortcuts (space=play/pause, arrows=seek/volume) — you already have forward/backward/volume icons, just needs bindings. _(2026-12-31. Up/down used to change the playback speed; they now change the volume.)_

- [x] "Continue listening" / recently played row — File.lastInteraction is already tracked per file but only used for the "last seen" highlight in the tree; a small recently-played strip at the top would be nearly free. _(2026-08-31, 4995ead)_

- [ ] Verify resume-position sync across devices — updateMetadata already persists currentTime per file; worth double-checking this is actually driving cross-device resume, since the plumbing looks already there. _(Checked by reading the code on 2026-12-31: it works only for positions saved on pause. The periodic save while playing, and the one when a file ends, never happen: `AudioPlayer.vue` emits `updateCurrentTime` with a plain number and `Home.vue` expects `{ currentTime }`. Needs that fix.)_


Bookmarks (already your most distinctive feature):

- [ ] Export bookmarks (e.g. as text/CSV/timestamps list) — useful if these are lecture/podcast notes.

- [ ] Jump-to-bookmark keyboard nav — you have BookmarkNavigation.vue already; could add prev/next-bookmark hotkeys.


Organization:

- [ ] Sort/filter by duration, upload date, last played. _(Sorting by duration is done, see TOP PRIORITY. Still open: upload date, last played, and filtering.)_

- [x] Folder-level completion badge (e.g. "3/12 complete") — pure frontend computed off File.completed, no backend change needed. _(2026-08-31, 4995ead)_

- [x] Bulk untag — bulk add-tags already exists (addTagsToMultipleFiles); mirror it with a remove version ($pull instead of $addToSet). _(2026-12-31)_

- [ ] Duplicate-upload detection — warn when a file with the same name+size already exists in the target folder, before it re-uploads to R2.


Account/sharing:

- [ ] File/Folder public sharing (not only between accounts)

- [ ] Storage quota display — you're on R2, presumably paying per GB; showing usage would be low-effort and useful.

- [ ] Notify/badge when something is newly shared with you — the Share model and SharedWithMe.vue already exist, but nothing currently surfaces "you have a new share" to the recipient.
