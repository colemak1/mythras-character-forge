// The 26 Core Combat Style Traits are the rulebook's own words (Core p.89),
// checked against the owner's copy on 2026-12-26. Each fingerprint is of the
// checked text: if one fails, compare the wording with the book before
// updating it. Rules from another page belong in the trait's `note`.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),ctx=vm.createContext({console});
for(const f of ['combat-rules','data'])vm.runInContext(fs.readFileSync(path.join(root,'js',f+'.js'),'utf8'),ctx);
const traits=JSON.parse(vm.runInContext('JSON.stringify(COMBAT_TRAITS.filter(t=>t.source==="Mythras"))',ctx));
const CHECKED={
 "Assassination": "be39165a70f9",
 "Batter Aside": "3cf49811692e",
 "Beast-back Lancer": "dbb4f3fc82b7",
 "Blind Fighting": "0b21b8b00412",
 "Cautious Fighter": "2239eda7ee64",
 "Chariot Fighting": "72a5d6002072",
 "Daredevil": "48c0dbf718e2",
 "Defensive Minded": "41bbf13d3bfe",
 "Do or Die": "e052d0e2f180",
 "Excellent Footwork": "4b767d40b384",
 "Formation Fighting": "9b152258bfe9",
 "Hidden Weapons": "bac49a3e3106",
 "Intimidating Scream": "518e42dde368",
 "Knockout Blow": "daf6e1a6aaf0",
 "Mancatcher": "21824ae301e2",
 "Mounted Combat": "758578da7fd8",
 "Ranged Marksman": "eb2186f6fb92",
 "Shield Splitter": "003cda6cdba9",
 "Shield Wall": "a996ad7fac68",
 "Siege Warfare": "9e31a8d97948",
 "Skirmishing": "ea7abde1280d",
 "Swashbuckling": "e07515dd8436",
 "Throw Weapons": "2ec55a92cdd4",
 "Trained Beast": "b8f1c14673ab",
 "Unarmed Prowess": "0ee583942ab2",
 "Water Combat": "86412c7bab56"
};
assert.deepEqual(traits.map(t=>t.name).sort(),Object.keys(CHECKED).sort());
for(const t of traits){
 assert.equal(crypto.createHash('sha256').update(t.desc).digest('hex').slice(0,12),CHECKED[t.name],t.name+' no longer matches Core p.89');
 assert.doesNotMatch(t.desc,/Core pp?\./,t.name+': page references go in the note');
}
console.log('PASS 26 Core traits match Core p.89');
