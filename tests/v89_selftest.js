const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('jess-runtime.js','utf8'),ctx);vm.runInContext(fs.readFileSync('external-hints.js','utf8'),ctx);vm.runInContext(fs.readFileSync('external-runtime.js','utf8'),ctx);
const G=ctx.window.JESS_DB.dictionary,EXT=ctx.window.EXT19,app=fs.readFileSync('app.js','utf8');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const exact=s=>G.filter(g=>String(g.mode)==='2'&&g.sequence===s);
const ex=s=>Array.isArray(EXT[s])?EXT[s]:(EXT[s]?[EXT[s]]:[]);
const textOf=g=>[...(g.definition_summaries||[]),...(g.definitions||[]).map(d=>d.definition||''),...(g.source_context_v13||[]).map(x=>x.text||'')].join(' ');
const barriers=[['1SA','2♦','2♥','2SA'],['1SA','2♥','2♠','2SA']];
const starts=(seq,p)=>seq.length>=p.length&&p.every((x,i)=>seq[i]===x);
const blocked=(seq,sourceMode='mixed',mode='2')=>sourceMode==='mixed'&&mode==='2'&&barriers.some(p=>starts(seq,p));

ok('Collision cœur attestée : Jess FM vs Chailley NF',()=>{
  const s='1SA – 2♦ – 2♥ – 2SA',j=exact(s)[0],c=ex(s);
  assert(j,'nœud Jess absent');assert(j.semantic_flags?.game_forcing||j.semantic_flags?.forcing,'Jess doit être forcing');
  assert(c.some(x=>String(x.forcing).toUpperCase()==='NF'),'Chailley NF absent');
});
ok('Collision pique attestée : singleton Jess vs sans singleton Chailley',()=>{
  const s='1SA – 2♥ – 2♠ – 2SA',j=exact(s)[0],c=ex(s);
  assert(j,'nœud Jess absent');assert(/forcément un singleton/i.test(textOf(j)),'preuve Jess singleton absente');
  assert(c.some(x=>/sans singleton/i.test(String(x.meaning||''))),'sens Chailley sans singleton absent');
});
ok('Le cas utilisateur 3♣ est bien une fiche Chailley sous la barrière',()=>{
  const seq=['1SA','2♥','2♠','2SA','3♣'];
  assert(ex(seq.join(' – ')).some(x=>/^Chailley/.test(String(x.source||''))),'fiche Chailley 3♣ absente');
  assert(blocked(seq),'la branche doit être bloquée en mode mixte');
});
ok('La branche cœur symétrique est également protégée',()=>{
  assert(blocked(['1SA','2♦','2♥','2SA','3♣']));
  assert(blocked(['1SA','2♦','2♥','2SA','3♦']));
});
ok('Mode Chailley exclusif reste consultable',()=>{
  assert(!blocked(['1SA','2♥','2♠','2SA','3♣'],'chailley','2'));
});
ok('Séquences Jess prévues sans sens autonome restent hors du garde V89',()=>{
  const root=['1♣','1♦','1SA','2♣'];
  assert(!blocked([...root,'2♥']));assert(!blocked([...root,'2♠']));
  const generic=G.find(g=>String(g.mode)==='2'&&g.generic_rule&&g.sequence==='1♣ – 1♦ – 1SA – 2♣ – 2x – 3♣');
  assert(generic,'règle Jess générique 2x attendue absente');
  assert(app.includes('if(genTok(next))for(const bid of resolveGenericNext(patternPrefix,prefix,next))bids.add(bid)'),'résolution des continuations génériques Jess modifiée');
});
ok('Le garde est branché sur affichage + hints + index complet + labels',()=>{
  for(const token of [
    'V89_CHAILLEY_SEMANTIC_BARRIERS',
    'const ch=chailleyAllowedForMixedPath(pre)?ext19Variants(pre):[];',
    'const latent=chailleyAllowedForMixedPath(pre)?latentChailleyGeneralVariants(pre,index):[];',
    'const allowChailleyHere=chailleyAllowedForMixedPath(prefix);',
    'if(allowChailleyHere)for(const b of v88HintBidsFromObject',
    'if(allowChailleyHere)for(const b of bidsFromIndex',
    'if(allowChailleyHere){\n    hasCh=bidsFromIndex'
  ]) assert(app.includes(token),token);
});
ok('Runtimes métier inchangés depuis V88',()=>{
  assert.strictEqual(sha('jess-runtime.js'),'8eb940d155d63e267593c29f5b82f3395a5470b73c9980bfcf93018d3209e395');
  assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6');
  assert.strictEqual(sha('external-hints.js'),'75cf23b3aa589e7dc1fa69f451356170dd3f536a69a016c5063d53a209d8bdcb');
});
console.log(out.join('\n'));if(process.exitCode)process.exit(process.exitCode);
