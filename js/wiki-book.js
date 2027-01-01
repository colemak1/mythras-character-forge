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
// Names that explain themselves when you point at them, and the section each one is in (tests/rules-terms.cjs
// checks the list against the text). Social Conflict has its own effects, which win inside that chapter.
const WIKI_TERMS={
  "combat-core":{
   "Accidental Injury":"accidental-injury","Arise":"arise","Bash":"bash","Bleed":"bleed","Blind Opponent":"blind-opponent",
   "Bypass Armour":"bypass-armour","Choose Location":"choose-location","Circumvent Cover":"circumvent-cover","Circumvent Parry":"circumvent-parry",
   "Close Range":"close-range","Compel Surrender":"compel-surrender","Damage Weapon":"damage-weapon","Disarm Opponent":"disarm-opponent",
   "Drop Foe":"drop-foe","Duck Back":"duck-back","Enhance Parry":"enhance-parry","Entangle":"entangle","Flurry":"flurry",
   "Force Failure":"force-failure","Grip":"grip","Impale":"impale","Kill Silently":"kill-silently","Marksman":"marksman",
   "Maximise Damage":"maximise-damage","Open Range":"open-range","Overextend Opponent":"overextend-opponent","Overpenetration":"overpenetration",
   "Pin Down":"pin-down","Pin Weapon":"pin-weapon","Prepare Counter":"prepare-counter","Press Advantage":"press-advantage",
   "Rapid Reload":"rapid-reload","Remise":"remise","Scar Foe":"scar-foe","Select Target":"select-target","Slip Free":"slip-free",
   "Stand Fast":"stand-fast","Stun Location":"stun-location","Sunder":"sunder","Take Weapon":"take-weapon","Trip Opponent":"trip-opponent",
   "Weapon Malfunction":"weapon-malfunction-firearms","Withdraw":"withdraw"},
  "skills-core":{
   "Athletics":"athletics-str-dex","Boating":"boating-str-con","Brawn":"brawn-str-siz","Conceal":"conceal-dex-pow","Customs":"customs-int-x2",
   "Dance":"dance-dex-cha","Deceit":"deceit-int-cha","Drive":"drive-dex-pow","Endurance":"endurance-con-x2","Evade":"evade-dex-x2",
   "First Aid":"first-aid-dex-int","Influence":"influence-cha-x2","Insight":"insight-int-pow","Locale":"locale-int-x2",
   "Native Tongue":"native-tongue-int-cha","Perception":"perception-int-pow","Ride":"ride-dex-pow","Sing":"sing-pow-cha","Stealth":"stealth-dex-int",
   "Swim":"swim-str-con","Unarmed":"unarmed-str-dex","Willpower":"willpower-pow-x2","Acting":"acting-cha-x2","Acrobatics":"acrobatics-str-dex",
   "Art":"art-pow-cha","Binding":"binding-pow-cha","Bureaucracy":"bureaucracy-int-x2","Commerce":"commerce-int-cha","Courtesy":"courtesy-int-cha",
   "Craft":"craft-dex-int","Culture":"culture-int-x2","Devotion":"devotion-pow-cha","Disguise":"disguise-int-cha","Engineering":"engineering-int-x2",
   "Exhort":"exhort-int-cha","Folk Magic":"folk-magic-pow-cha","Gambling":"gambling-int-pow","Healing":"healing-int-pow",
   "Invocation":"invocation-int-x2","Language":"language-int-cha","Literacy":"literacy-int-x2","Lockpicking":"lockpicking-dex-x2",
   "Lore":"lore-int-x2","Mechanisms":"mechanisms-dex-int","Meditation":"meditation-int-con","Musicianship":"musicianship-dex-cha",
   "Mysticism":"mysticism-pow-con","Navigation":"navigation-int-pow","Oratory":"oratory-pow-cha","Seamanship":"seamanship-int-con",
   "Seduction":"seduction-int-cha","Shaping":"shaping-int-pow","Sleight":"sleight-dex-cha","Streetwise":"streetwise-pow-cha",
   "Survival":"survival-con-pow","Teach":"teach-int-cha","Track":"track-int-con","Trance":"trance-pow-con"},
  "companion-social":{
   "Accidental Humiliation":"accidental-humiliation-defensive","Choose Resolution Pool":"choose-resolution-pool",
   "Circumvent Defence":"circumvent-defence-offensive-critical-only","Compel Capitulation":"compel-capitulation-offensive-critical-only",
   "Disarm Opponent":"disarm-opponent-offensive-defensive","Emotional Impale":"emotional-impale-offensive",
   "Entangling Argument":"entangling-argument-offensive-defensive","Expose Flaws":"expose-flaws-offensive",
   "Force Failure":"force-failure-offensive-defensive-opponent-fumbles","Maximise Damage":"maximise-damage-offensive-critical-only",
   "Obfuscate Opponent":"obfuscate-opponent-defensive","Prepare Counter":"prepare-counter-defensive",
   "Shake Confidence":"shake-confidence-offensive-defensive","Sow Doubt":"sow-doubt-defensive","Stun":"stun-offensive",
   "Trip Opponent":"trip-opponent-offensive-defensive","Withdraw":"withdraw"}};
