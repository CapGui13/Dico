'use strict';
const fs=require('fs'),vm=require('vm');
const appPath=process.argv[2]||'app.js';
const src=fs.readFileSync(appPath,'utf8');
function extractFunction(name){
  const marker=`function ${name}(`; const start=src.indexOf(marker);
  if(start<0)throw new Error(`function ${name} not found`);
  const brace=src.indexOf('{',start); let depth=0,quote=null,esc=false,templateDepth=0;
  for(let i=brace;i<src.length;i++){
    const ch=src[i],prev=src[i-1];
    if(quote){
      if(esc){esc=false;continue}
      if(ch==='\\'){esc=true;continue}
      if(ch===quote){quote=null;continue}
      continue;
    }
    if(ch==='"'||ch==="'"){quote=ch;continue}
    // Functions under test contain no template literals; reject rather than silently misparse.
    if(ch==='`')throw new Error(`template literal encountered while extracting ${name}`);
    if(ch==='{')depth++;
    else if(ch==='}' && --depth===0)return src.slice(start,i+1);
  }
  throw new Error(`unterminated function ${name}`);
}
const names=['bidSortKey','isContractBid','lastContractBid','auctionIsClosed','shouldRestartOnBid'];
const code=names.map(extractFunction).join('\n');
const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);
const cases=[
  [['1♠','Passe','Passe','Passe'],'1♣',true,'nouvelle donne après trois Passe'],
  [['1♠','Passe','Passe','Passe'],'Passe',true,'nouvelle donne commençant par Passe'],
  [['Passe','Passe','Passe','Passe'],'1♦',true,'nouvelle donne après passe général'],
  [['Passe','Passe','Passe'],'Passe',false,'le quatrième Passe ferme la donne courante'],
  [['1♣','Passe','1♠'],'2♣',false,'continuation normale'],
  [['1♣','Passe','1♠'],'1♦',true,'restart rapide V72 conservé'],
  [['1♣','Passe','1♠'],'Passe',false,'Passe reste une continuation hors enchère fermée'],
  [['1♠','Passe','Passe','Passe'],'X',false,'X ne peut pas ouvrir une nouvelle donne']
];
let pass=0;
for(const [prefix,bid,exp,label] of cases){
  const got=ctx.shouldRestartOnBid(prefix,bid);
  if(got!==exp){console.log(`FAIL ${label}: got=${got} expected=${exp}`);process.exitCode=1}else{console.log(`PASS ${label}`);pass++}
}
if(!src.includes("pushUndoSnapshot();\n    state.seq=[...parentNow,b.dataset.alt]")){console.log('FAIL snapshot avant remplacement alternatif');process.exitCode=1}else{console.log('PASS snapshot avant remplacement alternatif');pass++}
if(!src.includes("const sub=$('nextSub'),term=terminalStatus(prefix);")){console.log('FAIL branche affichage statut terminal');process.exitCode=1}else{console.log('PASS branche affichage statut terminal');pass++}
console.log(`RESULT ${pass}/${cases.length+2}`);
