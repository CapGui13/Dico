const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

global.window=global;
class CL{constructor(){this.s=new Set()}toggle(c,v){if(v===undefined){if(this.s.has(c))this.s.delete(c);else this.s.add(c)}else v?this.s.add(c):this.s.delete(c)}add(c){this.s.add(c)}remove(c){this.s.delete(c)}contains(c){return this.s.has(c)}}
class El{constructor(id=''){this.id=id;this.innerHTML='';this.textContent='';this.value='';this.style={};this.classList=new CL();this.dataset={};this.disabled=false;this.children=[];this.attrs={}}addEventListener(){}appendChild(x){this.children.push(x);if(x.onload)setTimeout(()=>x.onload(),0)}replaceChildren(...xs){this.children=[...xs]}insertBefore(x,ref){const i=this.children.indexOf(ref);if(i<0)this.children.push(x);else this.children.splice(i,0,x)}querySelectorAll(){return []}closest(){return null}setAttribute(k,v){this.attrs[k]=String(v)}}
const ids=`modeNotice hero essentialCard expertDetails expertSources expertAudit metaCard detailsPanel evidencePanel sourcesPanel nextTitle nextSub nextGrid siblingWrap siblingGrid siblingSub currentStrip historyStack readGrid mode2 mode4 mode2Top mode4Top dealerCampRow dealerUs dealerThem invertDealer applyManual manual manualError undo clear callGrid auctionHead auctionCols searchResults sourceModeHint sourceMixed sourceJess sourceChailley sourceRefs`.split(/\s+/);
const map=new Map(ids.map(id=>[id,new El(id)]));
global.document={getElementById:id=>map.get(id)||null,querySelectorAll:()=>[],createTreeWalker:()=>({nextNode:()=>null}),createDocumentFragment:()=>new El(),createElement:()=>new El(),createTextNode:t=>({nodeValue:t}),head:new El('head')};
global.NodeFilter={SHOW_TEXT:4};global.requestAnimationFrame=fn=>fn();global.scrollX=0;global.scrollY=0;global.scrollTo=()=>{};

for(const f of ['jess-runtime.js','jess-source-closure-v90.js','jess-source-closure-v91.js','jess-route-provenance-v92.js','external-hints.js','external-runtime.js']) vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f});
global.__JESS_EXTERNAL_READY__=true;
let app=fs.readFileSync('app.js','utf8');
app += `\n;global.__V93TEST__={
  get:()=>JSON.parse(JSON.stringify(state)),
  set:o=>{Object.assign(state,o);v88ClearAllCaches()},
  parseDetailed,undoContextKey,pushUndoSnapshot,restoreUndoSnapshot,hasUndoSnapshotForCurrentContext,
  next:p=>[...jessContinuationBidSet(p)],setSourceMode
};`;
vm.runInThisContext(app,{filename:'app.js'});
const T=global.__V93TEST__,G=window.JESS_DB.dictionary;

ok('Parser manuel valide : notation française et SA normalisées',()=>{
  const r=T.parseDetailed('1T 1K 1NT Passe X XX');
  assert.deepStrictEqual(r.invalid,[]);assert.deepStrictEqual(r.tokens,['1♣','1♦','1SA','Passe','X','XX']);
});
ok('Parser manuel strict : aucun fragment inconnu n’est supprimé silencieusement',()=>{
  const r=T.parseDetailed('1T toto 1K ???');
  assert.deepStrictEqual(r.tokens,['1♣','1♦']);assert.deepStrictEqual(r.invalid,['toto','???']);
});
ok('Undo est isolé par mode : snapshot Séq à 2 inaccessible en Séq à 4',()=>{
  T.set({mode:'2',dealerCamp:'us',sourceMode:'mixed',scenario:'*',opponentProfile:'standard',seq:['1♣'],selected:0});T.pushUndoSnapshot();
  T.set({mode:'4',seq:[],selected:null});assert.strictEqual(T.hasUndoSnapshotForCurrentContext(),false);assert.strictEqual(T.restoreUndoSnapshot(),false);assert.deepStrictEqual(T.get().seq,[]);
});
ok('Undo est aussi isolé par donneur et filtre de source',()=>{
  T.set({mode:'4',dealerCamp:'us',sourceMode:'mixed',scenario:'*',opponentProfile:'standard',seq:['Passe'],selected:0});T.pushUndoSnapshot();
  T.set({dealerCamp:'them',seq:[],selected:null});assert.strictEqual(T.restoreUndoSnapshot(),false);
  T.set({dealerCamp:'us',sourceMode:'jess'});assert.strictEqual(T.restoreUndoSnapshot(),false);
});
ok('Les 89 anciennes routes mode4 commençant par Passe sont encore présentes',()=>{
  const arr=G.filter(g=>String(g.mode)==='4'&&!g.hidden_v12&&!g.hidden_v78_hygiene&&!g.hidden_v79_reconciliation&&!g.hidden_v83_structural_hygiene&&String(g.sequence||'').split(' – ')[0]==='Passe');assert.strictEqual(arr.length,89);
});
ok('Passe initial est éclairable en Séq à 4, donneur Nous',()=>{
  T.set({mode:'4',dealerCamp:'us',sourceMode:'mixed',scenario:'*',opponentProfile:'standard',seq:[],selected:null});assert(T.next([]).includes('Passe'));
});
ok('Passe initial est éclairable en Séq à 4, donneur Eux',()=>{
  T.set({mode:'4',dealerCamp:'them',sourceMode:'mixed',scenario:'*',opponentProfile:'standard',seq:[],selected:null});assert(T.next([]).includes('Passe'));
});
ok('Filtres source visibles dans index.html',()=>{
  const h=fs.readFileSync('index.html','utf8');for(const id of ['sourceMixed','sourceJess','sourceChailley','sourceRefs','sourceModeHint'])assert(h.includes(`id="${id}"`),id);
});
ok('Mode Chailley exclusif reste sélectionnable et ne modifie pas la séquence',()=>{
  T.set({mode:'2',dealerCamp:'us',sourceMode:'mixed',scenario:'*',opponentProfile:'standard',seq:['1SA'],selected:0});T.setSourceMode('chailley');const s=T.get();assert.strictEqual(s.sourceMode,'chailley');assert.deepStrictEqual(s.seq,['1SA']);
});
ok('Runtimes métier restent bit-identiques à V92/V91',()=>{
  assert.strictEqual(sha('jess-runtime.js'),'8eb940d155d63e267593c29f5b82f3395a5470b73c9980bfcf93018d3209e395');
  assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6');
  assert.strictEqual(sha('external-hints.js'),'75cf23b3aa589e7dc1fa69f451356170dd3f536a69a016c5063d53a209d8bdcb');
});
console.log(out.join('\n'));if(process.exitCode)process.exit(process.exitCode);
