const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('jess-runtime.js','utf8'),ctx);
const db=ctx.window.JESS_DB, v85=ctx.window.JESS_PEDAGOGY_V85, v86=ctx.window.JESS_PEDAGOGY_V86;
const out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const get=seq=>db.dictionary.find(g=>g.mode==='2'&&g.sequence===seq);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

ok('Runtime V86 chargé',()=>assert(v86&&v86.version==='V86'));
ok('V85 conservée',()=>assert(v85&&v85.version==='V85'&&v85.applied_group_count===3));
ok('15 continuations source-fermé créées',()=>assert.strictEqual(v86.created_group_count,15));
ok('42 groupes pédagogiques V86',()=>assert.strictEqual(v86.pedagogy_group_count,42));
ok('Nombre total de groupes = 3706',()=>assert.strictEqual(db.dictionary.length,3706));
ok('IDs uniques',()=>assert.strictEqual(new Set(db.dictionary.map(g=>g.id)).size,db.dictionary.length));

const roots={
 '1♣ – 1♥ – 2♣ – 2♦':'relais de poursuite artificiel/collant',
 '1♣ – 1♠ – 2♣ – 2♦':'dénie ♥4',
 '1♦ – 1♠ – 2♦ – 2♥':'semi-naturelle, 10H+',
 '1♣ – 1♠ – 2♣ – 2♥':'♠5♥4+, 10H+'
};
ok('Les 4 racines 3eF sont clarifiées',()=>{for(const [seq,txt] of Object.entries(roots)){const g=get(seq);assert(g&&g.pedagogy_v86);assert(g.pedagogy_v86.summary.includes(txt),seq)}});

ok('Zone A 2SA matérialisée proprement',()=>{
 for(const seq of ['1♣ – 1♥ – 2♣ – 2♦ – 2SA','1♣ – 1♠ – 2♣ – 2♦ – 2SA','1♦ – 1♠ – 2♦ – 2♥ – 2SA']){
   const g=get(seq);assert(g&&g.audit_v86&&g.semantic_flags.non_forcing);assert(g.pedagogy_v86.summary.includes('Zone A'));
 }
});
ok('Répétitions de mineure zone A présentes',()=>{
 assert(get('1♣ – 1♥ – 2♣ – 2♦ – 3♣').pedagogy_v86.summary.includes('6+♣'));
 assert(get('1♦ – 1♠ – 2♦ – 2♥ – 3♦').pedagogy_v86.summary.includes('6+♦'));
});
ok('Soutien de 3e couleur ♦ zone B correctement formulé',()=>{
 for(const seq of ['1♣ – 1♥ – 2♣ – 2♦ – 3♦','1♣ – 1♠ – 2♣ – 2♦ – 3♦']){
   const g=get(seq);assert(g.semantic_flags.game_forcing);assert(g.pedagogy_v86.summary.includes('4 cartes à ♦'));assert(!g.pedagogy_v86.summary.includes('4♦'));
 }
});
ok('Soutiens majeurs zone B à saut présents',()=>{
 for(const seq of ['1♣ – 1♥ – 2♣ – 2♦ – 3♥','1♣ – 1♠ – 2♣ – 2♦ – 3♠','1♦ – 1♠ – 2♦ – 2♥ – 3♠']){
   const g=get(seq);assert(g&&g.semantic_flags.game_forcing);assert(/garantit 3 cartes/.test(g.pedagogy_v86.summary));
 }
});
ok('3SA est traité comme manche atteinte, pas comme forcing de reparler',()=>{
 for(const seq of ['1♣ – 1♥ – 2♣ – 2♦ – 3SA','1♣ – 1♠ – 2♣ – 2♦ – 3SA','1♦ – 1♠ – 2♦ – 2♥ – 3SA']){
   const g=get(seq);assert(g);assert.strictEqual(!!g.semantic_flags.game_forcing,false);assert(g.pedagogy_v86.summary.includes('manche est atteinte'));
 }
});
ok('Exception ♥4 après 1♦–1♠–2♦–2♥ explicitée',()=>{
 const g=get('1♦ – 1♠ – 2♦ – 2♥ – 3♥');assert(g.pedagogy_v86.summary.includes('même avec une main minimum'));assert(g.pedagogy_v86.summary.includes('zone n’est donc pas distinguée'));
});
ok('4e couleur V85 reste source et reçoit le contexte V86',()=>{
 const g=get('1♦ – 1♠ – 2♦ – 2♥ – 3♣');assert(g.pedagogy_v85&&g.pedagogy_v86);assert(g.pedagogy_v86.summary.includes('4e couleur chère'));assert(g.pedagogy_v86.summary.includes('forcing manche'));
});
ok('3eF naturelle : préférence 2♠ non surinterprétée',()=>{
 const g=get('1♣ – 1♠ – 2♣ – 2♥ – 2♠');assert(g.pedagogy_v86.summary.includes('2 cartes'));assert(g.pedagogy_v86.summary.includes('ne garantit donc pas un fit 5/3'));
});

ok('Continuations profondes après le fit ♥ clarifiées',()=>{
 assert(get('1♣ – 1♥ – 2♣ – 2♦ – 2♥ – 2SA').pedagogy_v86.summary.includes('Enchère d’essai'));
 assert(get('1♣ – 1♥ – 2♣ – 2♦ – 2♥ – 2SA – 3♥').pedagogy_v86.summary.includes('minimum'));
 assert(get('1♣ – 1♥ – 2♣ – 2♦ – 2♥ – 2SA – 4♥').pedagogy_v86.summary.includes('maximum'));
});
ok('PoC naturel développé en Passe ou Corrige',()=>assert(get('1♣ – 1♠ – 2♣ – 2♥ – 2♠ – 4♥').pedagogy_v86.summary.includes('Passe ou Corrige')));
ok('Répétition de la 3e couleur après 2SA distinguée',()=>{
 const g=get('1♦ – 1♠ – 2♦ – 2♥ – 2SA – 3♥');assert(g.pedagogy_v86.summary.includes('naturelle'));assert(g.pedagogy_v86.summary.includes('non forcing'));
 const h=get('1♦ – 1♠ – 2♦ – 2♥ – 2♠ – 3♥');assert(h.pedagogy_v86.summary.includes('recherche de tenues'));
});
ok('Aucune symétrie 1♦–1♥ artificiellement inventée',()=>assert(!get('1♦ – 1♥ – 2♦ – 2♠ – 3♣')));
ok('Toutes les créations V86 sont mode 2 et sourcées',()=>{for(const seq of v86.created_sequences){const g=get(seq);assert(g);const defs=(g.definitions||[]).filter(d=>d.audit_v86_key);assert(defs.length>=1);assert(defs.every(d=>d.source_path==='02 - Ouverture mineure/07 - 3eF & 4eF.docx'));}});
ok('app.js donne priorité à pedagogy_v86',()=>{const s=fs.readFileSync('app.js','utf8');assert(s.includes('if(g.pedagogy_v86?.summary)'));assert(s.includes('ped86.sections'));assert(s.includes('g.pedagogy_v86?.badges'));});
ok('external-runtime.js bit-identique à V85',()=>assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6'));
ok('17 arbitrages humains bit-identiques à V85',()=>assert.strictEqual(sha('arbitrages/Arbitrages_Jess_V83_17_cas_clarifies.docx'),'57a64627b3a2432179aaec53c5df6e9097eeb2342359f57f93550633d207ce96'));
ok('Conflits forts V83 bit-identiques',()=>assert.strictEqual(sha('audit/V83_ACTIVE_STRONG_CONFLICTS_14.json'),'ab5b68b1761184764af519cc6020941e9353ba2548a797f8c50c5a855de93670'));

console.log(out.join('\n'));if(process.exitCode)process.exit(process.exitCode);
