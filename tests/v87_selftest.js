const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('external-runtime.js','utf8'),ctx);
const app=fs.readFileSync('app.js','utf8');
const a=app.indexOf('function cleanExternalDisplayText'),b=app.indexOf('function externalVariantsForDisplayedBid',a);
assert(a>=0&&b>a);vm.runInContext(app.slice(a,b),ctx);
const EXT=ctx.window.EXT19,out=[];function ok(name,fn){try{fn();out.push('[OK] '+name)}catch(e){out.push('[FAIL] '+name+' — '+e.message);process.exitCode=1}}
const mode2=seq=>(Array.isArray(EXT[seq])?EXT[seq]:[EXT[seq]]).filter(Boolean).filter(x=>x.scope==='mode2');
const display=seq=>ctx.mergeExternalDisplayVariants(mode2(seq));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

ok('Cas utilisateur fusionné en une seule définition',()=>{const x=display('1♣ – 1♥ – 2♣ – 2♦');assert.strictEqual(mode2('1♣ – 1♥ – 2♣ – 2♦').length,2);assert.strictEqual(x.length,1);assert(x[0].meaning.includes('3e couleur forcing artificielle'));assert(x[0].meaning.includes('avec ou sans ♦'));assert(x[0].meaning.includes('Non autoforcing'));assert(!/page suivante/i.test(x[0].meaning));assert.strictEqual(x[0]._merged_variants.length,2)});
ok('Analogue 1♣–1♠ fusionné',()=>{const x=display('1♣ – 1♠ – 2♣ – 2♦');assert.strictEqual(x.length,1);assert(x[0].meaning.includes('avec ou sans ♦'));assert(!/voir les développements/i.test(x[0].meaning))});
ok('Analogue 1♦–1♠ fusionné sans perdre les compléments utiles',()=>{const x=display('1♦ – 1♠ – 2♦ – 2♥');assert.strictEqual(x.length,1);assert(x[0].meaning.includes('avec ou sans ♥'));assert(x[0].meaning.includes('Peut signifier plusieurs choses'));assert(x[0].meaning.includes('priorité au fit ♠ par 3 cartes'))});
ok('Doublon strict/subsumé fusionné hors famille 3eF',()=>{const x=display('1♥ – Passe');assert.strictEqual(x.length,1);assert(x[0].meaning.includes('0 à 5HL'));assert(x[0].meaning.includes('6HL pour dire 1♠ ou 1SA'))});
ok('Une vraie pluralité sémantique reste séparée',()=>{const candidates=Object.entries(EXT).find(([seq,vals])=>{const r=(Array.isArray(vals)?vals:[vals]).filter(x=>x.scope==='mode2');if(r.length<2)return false;const d=ctx.mergeExternalDisplayVariants(r);return d.length>=2});assert(candidates,'aucune pluralité de contrôle trouvée');const [seq,vals]=candidates;const r=(Array.isArray(vals)?vals:[vals]).filter(x=>x.scope==='mode2'),d=ctx.mergeExternalDisplayVariants(r);assert(d.length>=2,seq)});
ok('Aucun renvoi documentaire ciblé ne survit dans les significations mode 2 affichées',()=>{const bad=[];for(const [seq,vals] of Object.entries(EXT)){for(const x of (Array.isArray(vals)?vals:[vals])){if(x.scope!=='mode2')continue;const c=ctx.cleanExternalDisplayText(x.meaning||'');if(/voir les développements page suivante|pour la suite,\s*(?:voir|cf\.)|voir\s+(?:ci-dessus|ci-dessous|plus haut|plus bas|page suivante)|cf\.\s+(?:ci-dessus|ci-dessous|plus haut|plus bas|introduction|page suivante)/i.test(c))bad.push([seq,c]);}}assert.strictEqual(bad.length,0,JSON.stringify(bad.slice(0,3)))});
ok('Les références parenthétiques cf./voir sont retirées du texte affiché',()=>{const c=ctx.cleanExternalDisplayText('Fort (cf. introduction). Plus fort (voir plus bas). Pour la suite, voir ci-dessus 3♣.');assert.strictEqual(c,'Fort. Plus fort.')});
ok('external-runtime.js inchangé depuis V86',()=>assert.strictEqual(sha('external-runtime.js'),'bd5f116a9951434f39e5774274854dc5ab69425841759df1455672c71edd10a6'));
ok('jess-runtime.js inchangé depuis V86',()=>assert.strictEqual(sha('jess-runtime.js'),'8eb940d155d63e267593c29f5b82f3395a5470b73c9980bfcf93018d3209e395'));
ok('app.js contient la fusion V87 et les sources fusionnées',()=>{assert(app.includes('mergeExternalDisplayVariants'));assert(app.includes('_merged_variants'));assert(app.includes('sources concordantes'));assert(app.includes('cleanExternalDisplayText'))});

let reducedSeq=0,rawCount=0,displayCount=0,mergedGroups=0;
for(const [seq,vals] of Object.entries(EXT)){
  const r=(Array.isArray(vals)?vals:[vals]).filter(x=>x.scope==='mode2');if(!r.length)continue;
  const d=ctx.mergeExternalDisplayVariants(r);rawCount+=r.length;displayCount+=d.length;if(d.length<r.length)reducedSeq++;
  mergedGroups+=d.filter(x=>x._display_merged).length;
}
ok('Réduction globale conservatrice mesurable',()=>{assert(reducedSeq>=80);assert(rawCount-displayCount>=81);assert(mergedGroups>=80)});
console.log(out.join('\n'));console.log(`[INFO] mode2: ${rawCount} variantes brutes -> ${displayCount} cartes d’affichage ; ${reducedSeq} séquences réduites.`);if(process.exitCode)process.exit(process.exitCode);
