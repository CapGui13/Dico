const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('jess-runtime.js','utf8'),ctx);
const db=ctx.window.JESS_DB, audit=ctx.window.JESS_PEDAGOGY_V85;
const out=[]; function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const cases=[
 ['1♣ – 1♥ – 2♣ – 2♦ – 2♠','chère'],
 ['1♣ – 1♠ – 2♣ – 2♦ – 2♥','économique'],
 ['1♦ – 1♠ – 2♦ – 2♥ – 3♣','chère']
];
ok('Runtime V85 chargé',()=>assert(audit&&audit.version==='V85'));
ok('Exactement 3 groupes clarifiés',()=>assert.strictEqual(audit.applied_group_count,3));
ok('Nombre de groupes Jess inchangé',()=>assert.strictEqual(db.dictionary.length,3691));
ok('Les 3 séquences exactes possèdent la clarification',()=>{for(const [seq,v] of cases){const g=db.dictionary.find(x=>x.mode==='2'&&x.sequence===seq);assert(g&&g.pedagogy_v85);assert.strictEqual(g.pedagogy_v85.variant,v);assert(g.pedagogy_v85.summary.includes('4e couleur'));assert(g.pedagogy_v85.summary.includes('3e couleur forcing'));}});
ok('Les fragments bruts source sont conservés',()=>{const g=db.dictionary.find(x=>x.sequence==='1♦ – 1♠ – 2♦ – 2♥ – 3♣');assert(g.definition_summaries.includes('chère (on dépasse 2♠)'));});
ok('Le cas symétrique non sourcé n’est pas créé',()=>{assert(!db.dictionary.some(x=>x.mode==='2'&&x.sequence==='1♦ – 1♥ – 2♦ – 2♠ – 3♣'));assert(audit.deliberately_not_invented.includes('1♦ – 1♥ – 2♦ – 2♠ – 3♣'));});
ok('app.js donne priorité à pedagogy_v85',()=>{const s=fs.readFileSync('app.js','utf8');assert(s.includes('if(g.pedagogy_v85?.summary)'));assert(s.includes('Comment lire cette enchère'));assert(s.includes("base.push('3e couleur forcing','4e couleur'"));});
ok('external-runtime.js inchangé par rapport à V84',()=>{const h=crypto.createHash('sha256').update(fs.readFileSync('external-runtime.js')).digest('hex');assert.strictEqual(h,'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6');});
console.log(out.join('\n')); if(process.exitCode)process.exit(process.exitCode);
