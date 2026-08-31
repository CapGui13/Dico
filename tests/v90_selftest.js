const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto'),cp=require('child_process');
const out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const ctx={window:{}};vm.createContext(ctx);
vm.runInContext(fs.readFileSync('jess-runtime.js','utf8'),ctx);
const before=ctx.window.JESS_DB.dictionary.length;
vm.runInContext(fs.readFileSync('jess-source-closure-v90.js','utf8'),ctx);
const G=ctx.window.JESS_DB.dictionary,meta=ctx.window.JESS_SOURCE_CLOSURE_V90;
const exact=s=>G.filter(g=>String(g.mode)==='2'&&g.sequence===s);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const index=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');

ok('V90 ajoute exactement 10 fermetures source',()=>{assert.strictEqual(before,3706);assert.strictEqual(G.length,3716);assert.strictEqual(meta.added,10)});
ok('Scanner V90 reproductible : 24 routes / 13 déjà indexées / 11 manquantes',()=>{const x=JSON.parse(cp.execFileSync(process.execPath,['tools/v90_source_rule_scanner.js'],{encoding:'utf8'}));assert.strictEqual(x.deterministic_routes_detected,24);assert.strictEqual(x.deterministic_routes_already_indexed,13);assert.strictEqual(x.missing_routes_detected,11)});
ok('3♣ Baron est désormais une fiche Jess exacte',()=>{
  const g=exact('1SA – 2♥ – 2♠ – 2SA – 3♣')[0];assert(g);assert(/♣4 en Baron/.test(g.definition_summaries[0]));assert.strictEqual(g.definitions[0].paragraph_index,125);assert(/Bellicaud/.test(g.definitions[0].source_path));
});
ok('3♦ Baron préexistant n’est pas dupliqué',()=>{assert.strictEqual(exact('1SA – 2♥ – 2♠ – 2SA – 3♦').length,1)});
ok('3SA après le même 2SA FM est maintenant référencé Jess',()=>{const g=exact('1SA – 2♥ – 2♠ – 2SA – 3SA')[0];assert(g);assert(/conclusion/i.test(g.definition_summaries[0]))});
ok('Texas cœur puis 2SA FM ferme fit + deux mineures',()=>{
 for(const s of ['1SA – 2♦ – 2♥ – 2SA – 3♣','1SA – 2♦ – 2♥ – 2SA – 3♦','1SA – 2♦ – 2♥ – 2SA – 3♥'])assert(exact(s)[0],s);
});
ok('Roudi explicite 2♠ / 2SA est matérialisé',()=>{
 assert(exact('1♣ – 1♠ – 1SA – 2♣ – 2♦ – 2♠')[0]);assert(exact('1♣ – 1♠ – 1SA – 2♣ – 2♦ – 2SA')[0]);
});
ok('2♣ fort : M4 après relais 3♦ est matérialisée',()=>{
 assert(exact('2♣ – 2♦ – 3♣ – 3♦ – 3♥')[0]);assert(exact('2♣ – 2♦ – 3♣ – 3♦ – 3♠')[0]);
});
ok('Toutes les fermetures V90 ont une source et un parent',()=>{
 for(const g of meta.groups){assert(g.source_closure_v90?.parent_sequence);assert(g.definitions?.[0]?.source_path);assert(Number.isInteger(g.definitions?.[0]?.paragraph_index));}
});
ok('Chargement V90 précède app.js',()=>{
 const a=index.indexOf('jess-runtime.js'),b=index.indexOf('jess-source-closure-v90.js'),c=index.indexOf('app.js');assert(a>=0&&b>a&&c>b);
});
ok('Garde sémantique V89 conservé',()=>{assert(app.includes('V89_CHAILLEY_SEMANTIC_BARRIERS'));assert(app.includes("['1SA','2♥','2♠','2SA']"))});
ok('Gros runtimes métier restent bit-identiques V89',()=>{
 assert.strictEqual(sha('jess-runtime.js'),'8eb940d155d63e267593c29f5b82f3395a5470b73c9980bfcf93018d3209e395');
 assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6');
 assert.strictEqual(sha('external-hints.js'),'75cf23b3aa589e7dc1fa69f451356170dd3f536a69a016c5063d53a209d8bdcb');
});
console.log(out.join('\n'));if(process.exitCode)process.exit(process.exitCode);
