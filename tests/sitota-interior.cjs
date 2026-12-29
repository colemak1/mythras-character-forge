"use strict";
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const sitota=fs.readFileSync(path.join(root,'js/sitota.js'),'utf8');
const css=fs.readFileSync(path.join(root,'sitota-interior.css'),'utf8');
const homeCss=sitota; // the home hero art is referenced from the renderer since the Stone reskin
// Cache freshness for every stamped asset is enforced by tests/asset-versions.cjs.
assert(/sitota-interior\.css\?v=[0-9a-f]{10}/.test(html),'Interior theme must be linked with a version stamp');
assert(/js\/sitota\.js\?v=[0-9a-f]{10}/.test(html),'Site script must be version-stamped');
assert(html.indexOf('sitota-theme.css?v=')>html.indexOf('sitota-interior.css?v='),'Stone theme should load after the interior styles');
assert.match(sitota,/document\.body\.dataset\.sitotaView\s*=\s*APPVIEW/,'Site view flag missing');
new vm.Script(sitota,{filename:'js/sitota.js'});
for (const view of ['account','library','campaigns','campaign','board','wiki','character','world']) {
  assert(css.includes('data-sitota-view="'+view+'"'),'Missing view: '+view);
}
assert.match(css,/body\[data-sitota-view="character"\] #rail/);
assert.match(css,/body\[data-sitota-view="character"\] #ledger/);
for (const selector of [
 'body[data-sitota-view="character"] #main button.pick',
 'body[data-sitota-view="character"] #main button.chip',
 'body[data-sitota-view="character"] #main .modeseg button.on',
 'body[data-sitota-view="character"] .foot button.nav.primary'
]) assert(css.includes(selector),'missing builder control style: '+selector);
assert(css.includes('border-bottom:2px solid var(--accent)'),'builder Next action must use line emphasis (Stone accent)');
assert(css.includes('background:transparent;'),'builder buttons should have unfilled states');
assert(!css.includes('body[data-sitota-view="play"]'),'builder restyle must not touch Play Mode');
assert(!css.includes('body[data-sitota-view="play"]'),'Play Mode must not be restyled');
assert(css.includes(':not([data-sitota-view="play"])'),'shared styles must explicitly exclude Play Mode');
assert(!css.includes('@media print'),'leave existing print and sheet styles untouched');
assert(!/data-sitota-view="play"\] \.pm-/.test(css),'no Play Mode selectors');
assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','sitota-rules.css'),'utf8'),/body\[data-sitota-view="wiki"\] \.wiki-article/);
assert(!css.includes('@media print'),'preserve existing Play Mode and sheet print rules');
assert(!css.includes('data-sitota-view="sheet"] .app'),'Printable sheet should not be themed as a dark app');
assert(!css.includes('assets/sitota-hero'),'Interior must not duplicate the licensed painting');
assert(homeCss.includes('assets/sitota-hero.avif'),'Homepage asset must remain intact');
assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length,'CSS braces unbalanced');
assert.equal((html.match(/<header\b/g)||[]).length,1);
console.log('PASS: interior CSS scope, all views, unchanged homepage art, printable sheet, cached script version');
