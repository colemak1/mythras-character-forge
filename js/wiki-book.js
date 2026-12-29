/* Where the books' exact text lives: data/rules/*.json, one file per book
   chapter, loaded only when it's wanted. Mythras Core (2016) and the Mythras
   Companion (2019), The Design Mechanism, used with written permission
   (docs/decisions.md, 2026-12-27). WIKI_BOOK_V changes with the text, so
   browsers fetch the new copy (tests/rules-book.cjs checks it). */
const WIKI_BOOK_V="6f75b7dabc";
const WIKI_BOOK_FILES={"characters-core": ["characters-core"],
  "culture-community-core": ["culture-community-core"],
  "careers-core": ["careers-core"],
  "skills-core": ["skills-core"],
  "equipment-core": ["equipment-core"],
  "system-core": ["system-core"],
  "combat-core": ["combat-core"],
  "magic-core": ["magic-core"],
  "folk-core": ["folk-core"],
  "animism-core": ["animism-core"],
  "mysticism-core": ["mysticism-core"],
  "sorcery-core": ["sorcery-core"],
  "theism-core": ["theism-core"],
  "cults-core": ["cults-core"],
  "creatures-core": ["creatures-core"],
  "gm-core": ["gm-core"],
  "companion-options": ["companion-options", "companion-heroes", "companion-vehicles"],
  "companion-social": ["companion-social"],
  "companion-sanity": ["companion-sanity"],
  "companion-chases": ["companion-chases"]};
// The chapter each printed page falls in, by first page, for "see page 80" links. The last entry ends the book.
const WIKI_PAGES={
  core:[[6,"characters-core"],[13,"culture-community-core"],[28,"careers-core"],[37,"skills-core"],[54,"equipment-core"],[68,"system-core"],[86,"combat-core"],[112,"magic-core"],[121,"folk-core"],[130,"animism-core"],[154,"mysticism-core"],[161,"sorcery-core"],[178,"theism-core"],[192,"cults-core"],[214,"creatures-core"],[278,"gm-core"],[293,""]],
  companion:[[2,"companion-options"],[14,"companion-social"],[24,"companion-sanity"],[31,"companion-options"],[41,"companion-chases"],[53,"companion-options"],[56,""]]};
