const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

// DOM minimal : suffisant pour initialiser app.js et tester le routage métier.
global.window=global;
class CL{constructor(){this.s=new Set()}toggle(c,v){if(v===undefined){if(this.s.has(c))this.s.delete(c);else this.s.add(c)}else v?this.s.add(c):this.s.delete(c)}add(c){this.s.add(c)}remove(c){this.s.delete(c)}contains(c){return this.s.has(c)}}
class El{constructor(id=''){this.id=id;this.innerHTML='';this.textContent='';this.value='';this.style={};this.classList=new CL();this.dataset={};this.disabled=false;this.children=[]}addEventListener(){}appendChild(x){this.children.push(x);if(x.onload)setTimeout(()=>x.onload(),0)}replaceChildren(...xs){this.children=[...xs]}querySelectorAll(){return []}closest(){return null}}
const ids=`modeNotice hero essentialCard expertDetails expertSources expertAudit metaCard detailsPanel evidencePanel sourcesPanel nextTitle nextSub nextGrid siblingWrap siblingGrid siblingSub currentStrip historyStack readGrid mode2 mode4 mode2Top mode4Top dealerCampRow dealerUs dealerThem invertDealer applyManual manual undo clear callGrid auctionHead auctionCols searchResults sourceModeHint sourceMixed sourceJess sourceChailley sourceRefs`.split(/\s+/);
const map=new Map(ids.map(id=>[id,new El(id)]));
global.document={getElementById:id=>map.get(id)||null,querySelectorAll:()=>[],createTreeWalker:()=>({nextNode:()=>null}),createDocumentFragment:()=>new El(),createElement:()=>new El(),createTextNode:t=>({nodeValue:t}),head:new El('head')};
global.NodeFilter={SHOW_TEXT:4};global.requestAnimationFrame=fn=>fn();global.scrollX=0;global.scrollY=0;global.scrollTo=()=>{};

for(const f of ['jess-runtime.js','jess-source-closure-v90.js','jess-source-closure-v91.js','jess-route-provenance-v92.js','external-hints.js','external-runtime.js']) vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f});
global.__JESS_EXTERNAL_READY__=true;
let app=fs.readFileSync('app.js','utf8');
app += `\n;global.__V92TEST__={set:o=>{Object.assign(state,o);v88ClearAllCaches()},blocked:s=>chailleyBlockedByJessSemantics(s),next:p=>[...jessContinuationBidSet(p)],path:s=>jessPathMatches(s),info:(p,b)=>jessPathContinuationInfo(p,b),meaning:(p,b)=>exactMeaningForContinuation(p,b),summary:s=>effectiveSummary(s),actor:i=>actorCampAt(i)};`;
vm.runInThisContext(app,{filename:'app.js'});
const T=global.__V92TEST__,G=window.JESS_DB.dictionary,R=window.JESS_ROUTE_V92;
const toks=s=>String(s||'').split(' – ').filter(Boolean);
const starts=(a,b)=>a.length>=b.length&&b.every((x,i)=>a[i]===x);

ok('V91 métier conservé : 3742 groupes après closures V90+V91',()=>{assert.strictEqual(G.length,3742);assert.strictEqual(window.JESS_SOURCE_CLOSURE_V91.added,26);assert(G.some(g=>g.sequence==='1♣ – 1♦ – 2SA – 3♣ – 3♦ – 3♥'))});
ok('Couche de provenance V92 chargée',()=>{assert.strictEqual(R.version,'V92');assert.strictEqual(R.scenario_a_count,138);assert(R.partnership_group_count>0);assert(R.table_group_count>0)});
ok('27 conflits F/NF audités couverts sauf faux positif 1SA–4SA',()=>{
  const conflicts=JSON.parse(fs.readFileSync('audit/V92_FORCING_CONFLICTS_SOURCE.json','utf8'));
  assert.strictEqual(conflicts.length,27);
  for(const x of conflicts){
    const s=toks(x.s);
    if(x.s==='1SA – 4SA')continue;
    assert(R.semantic_barriers.some(b=>starts(s,b)),x.s);
  }
  assert(!R.semantic_barriers.some(b=>b.join(' – ')==='1SA – 4SA'));
});
ok('Garde mixte généralisé : 1♥–1SA est bloqué, 1SA–4SA ne l’est pas',()=>{
  T.set({mode:'2',sourceMode:'mixed',dealerCamp:'us',scenario:'*'});
  assert.strictEqual(T.blocked(['1♥','1SA']),true);
  assert.strictEqual(T.blocked(['1SA','4SA']),false);
});
ok('Mode Chailley seul reste hors garde',()=>{T.set({mode:'2',sourceMode:'chailley'});assert.strictEqual(T.blocked(['1♥','1SA']),false)});
ok('Le garde survit à la réduction silence adverse en Séq à 4',()=>{
  T.set({mode:'4',sourceMode:'mixed',dealerCamp:'us',scenario:'*'});
  assert.strictEqual(T.blocked(['1SA','Passe','2♥','Passe','2♠','Passe','2SA','Passe']),true);
  assert.strictEqual(T.blocked(['1♥','Passe','1SA','Passe']),true);
});
ok('Drury est typé partenariat et reconstruit sur quatre sièges',()=>{
  const g=G.find(g=>g.mode==='4'&&g.scenario==='A — Notre camp ouvre / silence adverse'&&g.sequence==='Passe – 1♥ – 2♣'&&g.definition_summaries?.some(x=>/Drury/i.test(x)));
  assert(g);assert.strictEqual(g.route_kind_v92,'partnership');
  assert(g.display_routes_v92.some(r=>r.join(' – ')==='Passe – Passe – 1♥ – Passe – 2♣'));
});
ok('Une vraie intervention reste une route de table',()=>{
  const g=G.find(g=>g.mode==='4'&&g.sequence==='1♥ – X – 3♣');assert(g);assert.strictEqual(g.route_kind_v92,'table');assert(g.display_routes_v92.some(r=>r.join(' – ')==='1♥ – X – 3♣'));
});
ok('Toutes les routes V92 significatives rendues finissent sur notre camp',()=>{
  const meaningful=g=>(g.definitions||[]).some(d=>!d.exclude_from_primary_v5)||(g.definition_summaries||[]).some(x=>String(x||'').trim())||String(g.structural_v13?.text||'').trim();
  for(const g of G.filter(g=>String(g.mode)==='4'&&meaningful(g))){
    const start=/^[A-D]\s*—/.test(g.scenario||'')?'us':/^[E-J]\s*—/.test(g.scenario||'')?'them':null;if(!start)continue;
    for(const r of (g.display_routes_v92||[])){
      const final=(r.length-1)%2===0?start:(start==='us'?'them':'us');assert.strictEqual(final,'us',g.id+' '+g.sequence);
    }
  }
});
ok('Les 5 routes adverses mono-carton incomplètes sont mises en quarantaine, pas mal attribuées',()=>{
  assert.strictEqual(R.no_display_route_count,5);
  const q=G.filter(g=>String(g.mode)==='4'&&Array.isArray(g.display_routes_v92)&&g.display_routes_v92.length===0);
  assert(q.every(g=>/^[EF]\s*—/.test(g.scenario||'')));
});
ok('Drury devient atteignable avec les Passe de sièges réels',()=>{
  T.set({mode:'4',sourceMode:'mixed',dealerCamp:'us',scenario:'*'});
  assert(T.next([]).includes('Passe'));
  assert(T.next(['Passe']).includes('Passe'));
  assert(T.next(['Passe','Passe']).includes('1♥'));
  assert(T.next(['Passe','Passe','1♥']).includes('Passe'));
  assert(T.next(['Passe','Passe','1♥','Passe']).includes('2♣'));
  const m=T.meaning(['Passe','Passe','1♥','Passe'],'2♣');assert.strictEqual(m.origin,'jess');assert(/Drury/i.test(m.text));
});
ok('Chemin Jess sur un tour adverse garde une information après clic',()=>{
  T.set({mode:'4',sourceMode:'mixed',dealerCamp:'us',scenario:'*'});
  const i=T.info(['Passe'],'Passe');assert(i);assert.strictEqual(i.origin,'jess_path');assert(/silence/i.test(i.text));
});
ok('Route table compressée : le sens final Jess est rendu au bon siège',()=>{
  T.set({mode:'4',sourceMode:'mixed',dealerCamp:'us',scenario:'*'});
  const p=['1♣','1♦','1♥','Passe'];assert(T.next(p).includes('1♠'));
  const m=T.meaning(p,'1♠');assert.strictEqual(m.origin,'jess');assert(/♠3/.test(m.text));assert(T.path([...p,'1♠']));
});
ok('Donneur adverse : la provenance E conserve notre continuation au bon siège',()=>{
  T.set({mode:'4',sourceMode:'mixed',dealerCamp:'them',scenario:'*'});
  const p=['1♣','1♥','Passe'];assert(T.next(p).includes('1♠'));
  const m=T.meaning(p,'1♠');assert.strictEqual(m.origin,'jess');assert(/♠4/.test(m.text));
});
ok('Ordre de chargement runtime < V90 < V91 < V92 < hints < app',()=>{
  const x=fs.readFileSync('index.html','utf8');const names=['jess-runtime.js','jess-source-closure-v90.js','jess-source-closure-v91.js','jess-route-provenance-v92.js','external-hints.js','app.js'];let last=-1;for(const n of names){const i=x.indexOf(n);assert(i>last,n);last=i}
});
ok('Gros runtimes métier restent bit-identiques à V91',()=>{
  assert.strictEqual(sha('jess-runtime.js'),'8eb940d155d63e267593c29f5b82f3395a5470b73c9980bfcf93018d3209e395');
  assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6');
  assert.strictEqual(sha('external-hints.js'),'75cf23b3aa589e7dc1fa69f451356170dd3f536a69a016c5063d53a209d8bdcb');
});
console.log(out.join('\n'));if(process.exitCode)process.exit(process.exitCode);
