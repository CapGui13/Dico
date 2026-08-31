const fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.resolve(__dirname,'..');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'jess-runtime.js'),'utf8'),ctx,{timeout:10000});
const D=ctx.window.JESS_DB.dictionary;
const order={'♣':0,'♦':1,'♥':2,'♠':3,'SA':4}, letter={T:'♣',K:'♦',C:'♥',P:'♠'};
const tok=s=>String(s||'').split(' – ').filter(Boolean);
const bkey=b=>{const m=String(b).match(/^([1-7])(♣|♦|♥|♠|SA)$/);return m?(+m[1])*10+order[m[2]]:-1};
const nextSuit=(prefix,suit)=>{const hi=Math.max(-1,...prefix.map(bkey));for(let l=1;l<=7;l++){const b=l+suit;if(bkey(b)>hi)return b}return null};
const role=n=>n%2===0?'ouvreur':'répondant';
function normalizeBid(level,suit){suit=suit.toUpperCase()==='SA'?'SA':(letter[suit.toUpperCase()]||suit);return level+suit}
function nearestActor(text,pos){
  const head=text.slice(0,pos), ms=[];
  for(const [r,re] of [['ouvreur',/(?:l[’']\s*)?ouvreur/ig],['répondant',/(?:le\s+)?répondant/ig]]){let m;while((m=re.exec(head)))ms.push([m.index,r])}
  ms.sort((a,b)=>b[0]-a[0]);return ms[0]?.[1]||null;
}
const existing=new Set(D.map(g=>String(g.sequence||''))), records=[];
for(const g of D){
  if(String(g.mode)!=='2'||g.generic_rule||g.hidden_v12)continue;
  const prefix=tok(g.sequence), expected=role(prefix.length), hi=Math.max(-1,...prefix.map(bkey));
  for(const d of (g.definitions||[])){
    if(d.exclude_from_primary_v5||['continuation_rule','embedded_continuation_v80'].includes(d.role_v48))continue;
    const text=String(d.definition||d.raw_text||'').trim();if(!text)continue;
    const found=[];
    const explicit=/\b(conclut(?:\s+directement)?|rectifie|corrige|revient|saute|annonce|nomme|répond(?:\s+par)?)\s+(?:directement\s+)?(?:à\s+|a\s+|par\s+)?([1-7])\s*(SA|♣|♦|♥|♠|T|K|C|P)/ig;
    let m;while((m=explicit.exec(text))){if(nearestActor(text,m.index)!==expected)continue;const bid=normalizeBid(m[2],m[3]);if(bkey(bid)>hi)found.push([bid,'explicit_bid_action'])}
    const choice=/\bchoisit\s+entre\s+([1-7])\s*(SA|♣|♦|♥|♠|T|K|C|P)\s+et\s+([1-7])\s*(SA|♣|♦|♥|♠|T|K|C|P)/ig;
    while((m=choice.exec(text))){if(nearestActor(text,m.index)!==expected)continue;for(const [l,s] of [[m[1],m[2]],[m[3],m[4]]]){const bid=normalizeBid(l,s);if(bkey(bid)>hi)found.push([bid,'choice_between'])}}
    const fam=/\b(nomme|annonce|nommer|annoncer)\b/ig;
    while((m=fam.exec(text))){if(nearestActor(text,m.index)!==expected)continue;const tail=text.slice(fam.lastIndex,fam.lastIndex+120).split(/[.;]/,1)[0];const minor=/mineure\s+quatri[eè]me/i.test(tail)||/\bm4\b/.test(tail);const major=/majeure\s+quatri[eè]me/i.test(tail)||/\bM4\b/.test(tail);if(minor)for(const s of ['♣','♦'])found.push([nextSuit(prefix,s),'minor4_family']);if(major)for(const s of ['♥','♠'])found.push([nextSuit(prefix,s),'major4_family'])}
    const seen=new Set();for(const [bid,reason] of found){if(!bid||seen.has(bid))continue;seen.add(bid);const sequence=[...prefix,bid].join(' – ');records.push({sequence,parent:g.sequence,bid,reason,expected_actor:expected,text,source_path:d.source_path,paragraph_index:d.paragraph_index,already_exists:existing.has(sequence)})}
  }
}
const unique=[];const seenSeq=new Set();for(const r of records){if(seenSeq.has(r.sequence))continue;seenSeq.add(r.sequence);unique.push(r)}
const result={base_group_count:D.length,base_generic_rule_count:D.filter(g=>g.generic_rule).length,deterministic_routes_detected:unique.length,deterministic_routes_already_indexed:unique.filter(r=>r.already_exists).length,missing_routes_detected:unique.filter(r=>!r.already_exists).length,routes:unique};
console.log(JSON.stringify(result,null,2));
