/* Rules page contents: the chapters, their printed page and the words the
   contents search also matches. The rules themselves are the books' exact text
   in data/rules/ (js/wiki-book.js says which files); the site's own summaries
   were removed on 2026-12-28 (docs/decisions.md).

   This repository and site are public, so nothing private belongs here.
   The ids are links (#/wiki/<id>), so don't rename them. */
const WIKI_ORC_NOTICE="Rules text from the Mythras Core Rulebook (© 2016) and Mythras Companion (© 2019), used with permission from The Design Mechanism.";
const WIKI_CORE_ONLY=[
  {id:"characters-core",title:"Characters",page:"Core p. 6",
   topics:["Characteristics","Attributes","Standard Skills","Action Points","Damage Modifier","Hit Locations"]},
  {id:"culture-community-core",title:"Culture & Community",page:"Core p. 13",
   topics:["Barbarian","Civilised","Nomadic","Primitive","Background Events","Community","Passions"]},
  {id:"careers-core",title:"Careers",page:"Core p. 28",
   topics:["Careers","Age","Bonus Skill Points","Starting Equipment","Magic","Cult Membership"]},
  {id:"skills-core",title:"Skills",page:"Core p. 37",
   topics:["Standard Skills","Professional Skills","Difficulty Grades","Opposed Rolls","Skill Use"]},
  {id:"equipment-core",title:"Economics & Equipment",page:"Core p. 54",
   topics:["Income","Armour","Weapons","Encumbrance","Equipment"]},
  {id:"system-core",title:"Game System",page:"Core p. 68",
   topics:["Experience Rolls","Fatigue","Movement","Healing","Luck Points","Passions"]},
  {id:"combat-core",title:"Combat",page:"Core p. 86",
   topics:["Combat Styles","Action Points","Special Effects","Hit Locations","Parry","Weapons"]},
  {id:"magic-core",title:"Magic",page:"Core p. 112",
   topics:["Magical Disciplines","Magic Points","Magic Traditions"]},
  {id:"folk-core",title:"Folk Magic",page:"Core p. 121",
   topics:["Folk Magic Spells","Spell Traits"]},
  {id:"animism-core",title:"Animism",page:"Core p. 130",
   topics:["Trance","Binding","Spirits","Spirit Combat"]},
  {id:"mysticism-core",title:"Mysticism",page:"Core p. 154",
   topics:["Paths","Talents","Meditation"]},
  {id:"sorcery-core",title:"Sorcery",page:"Core p. 161",
   topics:["Invocation","Shaping","Spells"]},
  {id:"theism-core",title:"Theism",page:"Core p. 178",
   topics:["Devotion","Exhort","Miracles"]},
  {id:"cults-core",title:"Cults & Brotherhoods",page:"Core p. 192",
   topics:["Membership","Ranks","Benefits","Restrictions"]},
  {id:"creatures-core",title:"Creatures",page:"Core p. 214",
   topics:["Creature Abilities","Creatures as Characters","Chaos Features"]},
  {id:"gm-core",title:"Games Mastery",page:"Core p. 278",
   topics:["Investigations","Passions","Social Conflict","Magic"]},
  {id:"companion-social",title:"Social Conflict",page:"Companion p. 14",
   topics:["Debate","Politics","Trial","Negotiation","Confidence","Composure","Integrity","Resolve"]},
  {id:"companion-sanity",title:"Sanity & Corruption",page:"Companion p. 24",
   topics:["Tenacity","Fear","Horror","Madness","Corruption"]},
  {id:"companion-chases",title:"Chases & Races",page:"Companion p. 41",
   topics:["Pursuit","Race","Control Roll","Obstacles"]},
  {id:"companion-options",title:"Tactical Combat & Heroes",page:"Companion p. 2",
   topics:["Miniatures","Battle grid","Facing","Skill Pyramid","Pulp heroes","Paragons","Vehicles"]}
];
