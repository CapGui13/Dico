
const DB = window.JESS_DB;
const G = DB.dictionary;
// V56 OPTIMAL : les compléments externes ne sont pas chargés au démarrage.
window.EXT19 = window.EXT19 || {};
window.EXT48 = window.EXT48 || {};
let REF47 = window.EXT48 || window.EXT47 || {};
let externalLoaded = !!window.__JESS_EXTERNAL_READY__;
let externalLoadingPromise = null;
let externalLoadFailed = false;

function refreshExternalIndexes(){
  REF47 = window.EXT48 || window.EXT47 || {};
  // V76 : une entrée externe qui décrit explicitement une enchère impossible /
  // interdite reste consultable si l'utilisateur la clique, mais elle ne doit
  // jamais être proposée ni colorée comme continuation valide.
  CH_NEXT_INDEX = buildExternalNextIndex(window.EXT19 || {},isUsableExternalContinuationEntry);
  CH_STRICT_NEXT_INDEX = buildExternalNextIndex(window.EXT19 || {},e=>isDirectChailleyFiche(e)&&isUsableExternalContinuationEntry(e));
  REF_NEXT_INDEX = buildExternalNextIndex(REF47,isUsableExternalContinuationEntry);
  if(typeof V88_CACHE!=='undefined')v88ClearExternalCaches();
}
function ensureExternalLoaded(){
  if(externalLoaded) return Promise.resolve(true);
  if(externalLoadFailed) return Promise.resolve(false);
  if(externalLoadingPromise) return externalLoadingPromise;
  externalLoadingPromise = new Promise(resolve=>{
    const s=document.createElement('script');
    s.src='external-runtime.js';
    s.async=true;
    s.onload=()=>{
      externalLoaded=true; externalLoadFailed=false; refreshExternalIndexes();
      externalLoadingPromise=null;
      renderAll();
      resolve(true);
    };
    s.onerror=()=>{
      externalLoadFailed=true; externalLoadingPromise=null;
      console.error('Impossible de charger external-runtime.js');
      renderAll();
      resolve(false);
    };
    document.head.appendChild(s);
  });
  return externalLoadingPromise;
}
function externalReady(){ return externalLoaded; }
const $ = id => document.getElementById(id);
let state={mode:'2',seq:[],selected:null,dealerCamp:'us',opponentProfile:'standard',sourceMode:'mixed',scenario:'*'}; // V54: adversaires supposés standard, routage Jess automatique
// V88 — caches de lecture. Le dictionnaire et les sources sont immuables pendant une session :
// on évite donc de rescanner ~3700 groupes Jess et de refusionner les mêmes variantes externes
// à chaque clic / rerender. Les clés incluent tout le contexte susceptible de changer le résultat.
const V88_CACHE={all:new Map(),all2:new Map(),jessNext:new Map(),extNext:new Map(),extDisplay:new Map(),jessPath:new Map()};
const V92_ROUTE_PROGRESS_CACHE=new Map();
function v88CtxKey(prefix,tag=''){
  return [tag,state.mode,state.dealerCamp,state.opponentProfile,state.sourceMode,state.scenario,(prefix||[]).join('¦')].join('|');
}
function v88ClearExternalCaches(){V88_CACHE.extNext.clear();V88_CACHE.extDisplay.clear()}
function v88ClearAllCaches(){for(const m of Object.values(V88_CACHE))m.clear();V92_ROUTE_PROGRESS_CACHE.clear()}
let undoSnapshots=[];
// V93 — l'historique d'édition appartient à un contexte précis. Un Annuler en
// Séq à 4 ne doit jamais ressusciter une séquence créée en Séq à 2 (ni sous une
// autre source / un autre donneur). Les historiques des autres contextes restent
// conservés en mémoire, mais ils ne rendent pas le bouton Annuler actif ici.
function undoContextKey(){
  return [state.mode,state.dealerCamp,state.sourceMode,state.scenario,state.opponentProfile].join('|');
}
function cloneStateSnapshot(){return {seq:[...state.seq],selected:state.selected,contextKey:undoContextKey()};}
function pushUndoSnapshot(){undoSnapshots.push(cloneStateSnapshot()); if(undoSnapshots.length>100)undoSnapshots.shift();}
function currentUndoSnapshotIndex(){
  const key=undoContextKey();
  for(let i=undoSnapshots.length-1;i>=0;i--)if(undoSnapshots[i]?.contextKey===key)return i;
  return -1;
}
function hasUndoSnapshotForCurrentContext(){return currentUndoSnapshotIndex()>=0;}
function restoreUndoSnapshot(){
  const i=currentUndoSnapshotIndex(); if(i<0)return false;
  const [snap]=undoSnapshots.splice(i,1); state.seq=[...snap.seq]; state.selected=snap.selected; return true;
}

function oppositeCamp(c){ return c==='us'?'them':'us'; }
function actorCampAt(index){
  if(state.mode==='2')return 'us';
  return index%2===0 ? state.dealerCamp : oppositeCamp(state.dealerCamp);
}
function ownerToneClass(index){
  if(state.mode!=='4')return 'ours';
  return actorCampAt(index)==='them' ? 'theirs' : 'ours';
}
// V92 — modèle de chemin Séq à 4. Les sources Jess historiques mélangent
// séquences déjà écrites à quatre sièges et séquences de partenariat où les
// Passe adverses sont implicites. La couche jess-route-provenance-v92.js a
// pré-calculé des routes d'affichage canoniques, sans changer le sens métier.
function v92RouteKind(g){return g?.route_kind_v92||'table'}
function v92DisplayRoutes(g){
  const r=Array.isArray(g?.display_routes_v92)?g.display_routes_v92:[];
  return r.length?r:[toks(g.sequence)];
}
function v92RouteProgress(g,displayedPrefix){
  if(state.mode!=='4')return [];
  const prefix=displayedPrefix||[];
  const ck=[state.dealerCamp,g.id,prefix.join('¦')].join('|');
  if(V92_ROUTE_PROGRESS_CACHE.has(ck))return V92_ROUTE_PROGRESS_CACHE.get(ck);
  const routes=v92DisplayRoutes(g).filter(route=>{
    if(route.length<prefix.length)return false;
    return match(route.slice(0,prefix.length),prefix);
  });
  V92_ROUTE_PROGRESS_CACHE.set(ck,routes);
  return routes;
}
function v92GroupCompleteOnDisplayedPath(g,prefix){
  return v92RouteProgress(g,prefix).some(route=>route.length===(prefix||[]).length);
}
function v92GroupCanContinueOnDisplayedPath(g,prefix){
  return v92RouteProgress(g,prefix).some(route=>route.length>(prefix||[]).length);
}
function v92StaticSpecificity(g){
  let score=0;
  for(const p of toks(g.sequence)){
    if(!genTok(p))score+=20;
    else if(/^[1-7][Mm]'?$/.test(p))score+=10;
    else if(/^[1-7]x'?$/.test(p))score+=5;
  }
  return score;
}
function v92SemanticBarrierCandidates(seq){
  const out=[seq||[]];
  if(state.mode==='4'){
    const silent=silenceEquivalent(seq||[]);
    if(silent&&silent.length)out.push(silent);
  }
  return out;
}
function sourceIsChailleyOnly(){ return state.sourceMode==='chailley'; }
function sourceIsJessOnly(){ return state.sourceMode==='jess'; }
function sourceIsReferenceOnly(){ return state.sourceMode==='refs'; }
function sourceIsExternalOnly(){ return sourceIsChailleyOnly() || sourceIsReferenceOnly(); }
function sourceAllowsJess(){ return !sourceIsExternalOnly(); }
function sourceAllowsChailley(){ return !sourceIsJessOnly() && !sourceIsReferenceOnly(); }
function sourceAllowsReferences(){ return state.sourceMode==='mixed' || sourceIsReferenceOnly(); }

// V89 — garde de compatibilité sémantique Jess -> Chailley.
// En mode mixte, une fiche Chailley ne doit pas être greffée sous un nœud dont
// le sens Jess antérieur est explicitement incompatible avec la branche Chailley.
// Le mode « Chailley uniquement » reste volontairement inchangé : il permet de
// consulter la convention Chailley pour elle-même, sans la faire passer pour Jess.
const V89_CHAILLEY_SEMANTIC_BARRIERS=[
  {prefix:['1SA','2♦','2♥','2SA'],reason:'Jess : 2SA = relais forcing de manche ; Chailley : 2SA = proposition non forcing avec exactement 5♥.'},
  {prefix:['1SA','2♥','2♠','2SA'],reason:'Jess : le répondant qui transite par 2SA a nécessairement un singleton hors espoir de chelem et l’ouvreur poursuit en Baron/3SA ; Chailley : 2SA = proposition avec exactement 5♠ sans singleton.'}
];
const V92_CHAILLEY_SEMANTIC_BARRIERS=(window.JESS_ROUTE_V92?.semantic_barriers||V89_CHAILLEY_SEMANTIC_BARRIERS.map(x=>x.prefix)).map(prefix=>({prefix}));
function v89StartsWithSequence(seq,prefix){
  if(!Array.isArray(seq)||seq.length<prefix.length)return false;
  return prefix.every((bid,i)=>seq[i]===bid);
}
function chailleyBlockedByJessSemantics(seq){
  if(sourceIsChailleyOnly() || state.sourceMode!=='mixed')return false;
  return v92SemanticBarrierCandidates(seq||[]).some(candidate=>
    V92_CHAILLEY_SEMANTIC_BARRIERS.some(x=>v89StartsWithSequence(candidate,x.prefix))
  );
}
function chailleyAllowedForMixedPath(seq){
  return sourceAllowsChailley() && !chailleyBlockedByJessSemantics(seq);
}
function mode2Allowed(g){ return sourceAllowsJess() && !g.hidden_v12 && !g.hidden_v78_hygiene && !g.hidden_v79_reconciliation && !g.hidden_v83_structural_hygiene && String(g.mode)==='2'; }
function allMatchesMode2(prefix){
  const k=v88CtxKey(prefix,'all2');if(V88_CACHE.all2.has(k))return V88_CACHE.all2.get(k);
  const r=G.filter(g=>mode2Allowed(g) && match(toks(g.sequence),prefix));V88_CACHE.all2.set(k,r);return r;
}
function primaryMatchesMode2(prefix){
  const all=allMatchesMode2(prefix); if(!all.length)return [];
  const exact=all.filter(g=>toks(g.sequence).every((x,i)=>x===prefix[i]));
  if(exact.length)return exact;
  const max=Math.max(...all.map(g=>specificity(g,prefix)));
  return all.filter(g=>specificity(g,prefix)===max);
}
function genericApplicableMode2(prefix){
  const primary=new Set(primaryMatchesMode2(prefix).map(g=>g.id));
  return allMatchesMode2(prefix).filter(g=>g.generic_rule && !primary.has(g.id) && (activeDefs(g).length || (g.decoder_notes||[]).length));
}
function silenceEquivalent(full){
  if(state.mode!=='4' || state.dealerCamp!=='us')return null;
  const ours=[];
  for(let i=0;i<full.length;i++){
    if(actorCampAt(i)==='them'){
      if(full[i]!=='Passe')return null;
    }else ours.push(full[i]);
  }
  return ours;
}
function jessMatchesForDisplayedBid(pre,index){
  if(state.mode==='2'){
    if(pre.length===1)return primaryMatchesMode2(pre).map(openingViewGroup).filter(Boolean);
    return primaryMatches(pre);
  }
  // En Séq à 4, une définition Jess décrit notre camp. Les enchères adverses
  // restent du contexte de chemin et sont résolues par les sources externes.
  if(actorCampAt(index)!=='us')return [];
  if(pre.length===1){
    const direct=primaryMatches(pre);
    if(jessHasMeaning(direct))return direct;
    return primaryMatchesMode2(pre).map(openingViewGroup).filter(Boolean);
  }
  const competitive=primaryMatches(pre);
  if(jessHasMeaning(competitive))return competitive;
  const silent=silenceEquivalent(pre);
  if(silent && silent.length){
    const m2=primaryMatchesMode2(silent);
    if(jessHasMeaning(m2))return m2;
  }
  return competitive;
}

function hiddenSpecialProfilesForSequence(pre){
  if(!sourceAllowsJess())return [];
  if(state.mode!=='4' || state.opponentProfile!=='standard')return [];
  const key=pre.join(' – '),out=new Set();
  for(const g of G){
    if(g.sequence!==key)continue;
    for(const p of (g.requires_opponent_profile||[]))out.add(p);
  }
  return [...out];
}
const opponentProfileLabels={
  strong_club:'Trèfle fort / polonais',
  weak_nt:'1SA faible',
  multi_2d:'2♦ Multi',
  bmf_2h:'2♥ BMF',
  natural_weak_2d:'2♦ naturel faible'
};

const scenarioOptions=[...new Set(G.filter(g=>String(g.mode)==='4').map(g=>g.scenario).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
function isMixedKScenario(s){return /^K\s*—/.test(s||'')}
function isRareOpponentSystemScenario(s){return /^J\s*—/.test(s||'')}
function scenarioOptionAllowed(s){
  if(isMixedKScenario(s))return true; // explicit expert access only; never in Auto.
  return scenarioCamp(s)===state.dealerCamp;
}
function preferOpponentProfile(groups){
  if(state.mode!=='4'||state.opponentProfile==='standard')return groups;
  const specific=groups.filter(g=>(g.requires_opponent_profile||[]).includes(state.opponentProfile));
  return specific.length?specific:groups;
}
function contextCollisionInfo(groups){
  if(state.mode!=='4'||state.scenario!=='*'||!groups?.length)return null;
  const meaningful=groups.filter(g=>activeDefs(g).length||(g.definition_summaries||[]).length||g.structural_v13);
  const scenarios=[...new Set(meaningful.map(g=>g.scenario).filter(Boolean))];
  if(scenarios.length<2)return null;
  const meanings=refineSummaries(summaryOf(meaningful)).map(normalizeSummaryText).filter(Boolean);
  const keys=[...new Set(meanings.map(x=>x.toLocaleLowerCase('fr').replace(/[^a-z0-9♣♦♥♠]+/g,'')))];
  if(keys.length<2)return null;
  return {scenarios,meanings};
}
function contextCollisionHtml(groups){
  const c=contextCollisionInfo(groups); if(!c)return '';
  return `<div class="contextCollision"><b>Plusieurs fiches Jess correspondent à cette chaîne.</b> ${esc(c.scenarios.join(' · '))}<br>Les variantes sont conservées ensemble ; aucun choix manuel de contexte n’est requis.</div>`;
}
function chailleyLatentRule(id){
  const packs=[...(Array.isArray(window.EXT_GENERAL_RULES_V75)?window.EXT_GENERAL_RULES_V75:[]),...(Array.isArray(window.EXT_GENERAL_RULES_V73)?window.EXT_GENERAL_RULES_V73:[])];
  return packs.find(x=>x.id===id)||packs[0]||{source:'Chailley',source_url:null};
}
function contractParts(bid){
  const m=String(bid||'').match(/^([1-7])(♣|♦|♥|♠|SA)$/);
  return m?{level:+m[1],suit:m[2],key:(+m[1])*10+({'♣':0,'♦':1,'♥':2,'♠':3,'SA':4}[m[2]])}:null;
}
function lastContractKey(seq){
  let k=-1;
  for(const b of (seq||[])){const p=contractParts(b);if(p)k=p.key;}
  return k;
}
function cheapestLegalBidInSuit(seq,suit){
  const last=lastContractKey(seq),ord={'♣':0,'♦':1,'♥':2,'♠':3,'SA':4}[suit];
  if(ord===undefined)return null;
  for(let level=1;level<=7;level++)if(level*10+ord>last)return `${level}${suit}`;
  return null;
}
function latentExtVariant(pre,meaning,rule,forcing='?',extra={}){
  return [{sequence:pre.join(' – '),meaning,source:rule.source,source_url:rule.source_url,forcing,alert:false,outside_jess:true,scope:state.mode==='2'?'mode2':'mode4_any',latent_general_v75:true,...extra}];
}
function latentChailleyGeneralVariants(pre,index){
  if(!externalReady() || !sourceAllowsChailley())return [];
  if(!pre?.length || index!==pre.length-1)return [];
  const bid=pre[index],before=pre.slice(0,-1),bp=contractParts(bid);

  // V75-A — Répondant après ouverture majeure et intervention à la couleur (SEF 2024).
  // Une fiche exacte reste toujours prioritaire : cette fonction n'est appelée qu'en fallback.
  if(before.length===2 && /^1[♥♠]$/.test(before[0])){
    const op=contractParts(before[0]),itv=contractParts(before[1]);
    if(op&&itv&&itv.suit!=='SA'&&itv.suit!==op.suit){
      const r=chailleyLatentRule('chailley_fit_after_color_2024');
      if(bid==='2SA')return latentExtVariant(pre,'2SA fitté : exactement 3 atouts, 11–15HLD.',r,'F');
      if(bp&&bp.suit===op.suit){
        if(bp.level===2)return latentExtVariant(pre,`Soutien direct à ${bid} : 6–10HLD dans le SEF 2024.`,r,'NF');
        if(bp.level===3){
          const txt=itv.level>=2?'Soutien compétitif avec 4 atouts, environ 9–12HLD après intervention à saut.':'Soutien direct : 4 atouts, 11–12HLD.';
          return latentExtVariant(pre,txt,r,'NF');
        }
        if(bp.level===4)return latentExtVariant(pre,'Soutien de barrage : en principe 5 atouts (parfois 4), au maximum 8H.',r,'NF');
      }
      if(bp&&bp.suit===itv.suit){
        const cheapest=cheapestLegalBidInSuit(before,itv.suit),cp=contractParts(cheapest);
        if(cheapest===bid)return latentExtVariant(pre,'Cue-bid forcing de manche : au moins 13HLD et au moins 4 atouts.',r,'FM');
        if(cp&&bp.level>cp.level && bp.level>=3)return latentExtVariant(pre,`Splinter dans la couleur adverse : fit de 4 cartes, singleton ${itv.suit}, main de manche 13–15HLD.`,r,'FM');
      }
    }
  }

  // V75-B — Ouvreur après 1M-P-2M et intervention du n°4 : essai vs compétitif.
  if(before.length===4 && /^1[♥♠]$/.test(before[0]) && before[1]==='Passe' && before[2]===`2${before[0].slice(1)}`){
    const trump=before[0].slice(1),intBid=before[3],intP=contractParts(intBid),r=chailleyLatentRule('chailley_game_try_after_n4');
    if(bid===`3${trump}`)return latentExtVariant(pre,`Surenchère compétitive à 3${trump}, plutôt faible : ce n’est pas une proposition de manche.`,r,'NF');
    if(intBid==='X'){
      if(bid==='XX')return latentExtVariant(pre,'Surcontre : bonne deuxième zone (environ 16–17HL et plus) avec valeurs défensives ; les contres ultérieurs deviennent punitifs.',r,'F');
      if(bp&&bp.suit!=='SA'&&bp.suit!==trump && bp.key>lastContractKey(before.slice(0,3)))return latentExtVariant(pre,`Nouvelle couleur ${bid} : enchère d’essai, proposition de manche.`,r,'F');
    }else if(intP&&intP.suit!=='SA'){
      const threeTrump=contractParts(`3${trump}`),trial=[];
      for(const s of ['♣','♦','♥','♠']){
        if(s===trump||s===intP.suit)continue;
        const cb=cheapestLegalBidInSuit(before,s),p=contractParts(cb);
        if(cb&&p&&threeTrump&&p.key<threeTrump.key)trial.push(cb);
      }
      if(trial.includes(bid))return latentExtVariant(pre,`Enchère d’essai à ${bid} : proposition de manche.`,r,'F');
      if(bid==='X')return latentExtVariant(pre,trial.length?'Contre punitif : une enchère d’essai à la couleur restait disponible.':'Contre utilisé comme enchère d’essai, faute de place pour nommer une couleur.',r,trial.length?'NF':'F');
    }
  }

  // V75-C — L'ouvreur reparle après 1x-P-P et un réveil adverse.
  if(before.length===4 && /^1[♣♦♥♠]$/.test(before[0]) && before[1]==='Passe' && before[2]==='Passe'){
    const opening=contractParts(before[0]),wake=before[3],wp=contractParts(wake),r=chailleyLatentRule('chailley_opener_after_wakeup');
    if(wake==='X' && bid==='XX')return latentExtVariant(pre,'Surcontre : jeu régulier ou semi-régulier fort, 18H et plus, avec levées de défense.',r,'F');
    if(wp&&wp.suit!=='SA'){
      if(bid==='X')return latentExtVariant(pre,`Contre d’appel de l’ouvreur : au moins 18HL, faute de meilleure enchère, avec une courte à ${wp.suit}.`,r,'F');
      if(bid==='1SA')return latentExtVariant(pre,`1SA : 18–19HL, jeu régulier, avec un arrêt net à ${wp.suit}.`,r,'NF');
      if(bp&&bp.suit!=='SA'&&bp.suit!==wp.suit){
        const cheapest=cheapestLegalBidInSuit(before,bp.suit),cp=contractParts(cheapest);
        if(bp.suit===opening.suit){
          if(cheapest===bid)return latentExtVariant(pre,`Répétition libre de ${opening.suit} : couleur au moins 6e et robuste, avec une bonne ouverture (environ 16HL+).`,r,'NF');
          if(cp&&bp.level>cp.level)return latentExtVariant(pre,`Répétition à saut : couleur 7e, main très distribuée de type attaque-défense.`,r,'NF');
        }else{
          if(cheapest===bid)return latentExtVariant(pre,`Nouvelle couleur sans saut : bicolore 5-5 à partir d’environ 16HL ; avec seulement 5-4, il faut plutôt 18HL+.`,r,'F');
          if(cp&&bp.level>cp.level)return latentExtVariant(pre,`Nouvelle couleur à saut : ouverture très forte (20HL+) et vrai bicolore 5-5 ou 6-5.`,r,'F');
        }
      }
    }
  }

  // V75-D — Après un réveil par 2SA, Chailley conserve normalement Stayman et Texas.
  if(before.length===5 && /^1[♣♦]$/.test(before[0]) && before[1]==='Passe' && before[2]==='Passe' && before[3]==='2SA' && before[4]==='Passe'){
    const r=chailleyLatentRule('chailley_wakeup_2nt_system');
    if(bid==='3♣')return latentExtVariant(pre,'Stayman après le réveil à 2SA.',r,'F');
    if(bid==='3♦')return latentExtVariant(pre,'Texas ♥ après le réveil à 2SA.',r,'F');
    if(bid==='3♥')return latentExtVariant(pre,'Texas ♠ après le réveil à 2SA.',r,'F');
  }

  // V73 — Contres de réveil généraux décrits dans l'article « appel ou punitif ? ».
  if(bid==='X'){
    if(before.length<3 || before.at(-1)!=='Passe' || before.at(-2)!=='Passe')return [];
    const contract=before.at(-3),article=chailleyLatentRule('chailley_wakeup_1nt');
    if(contract==='1SA' && before.length>3){
      const exactException=before.length===5 && before[0]==='1♣' && before[1]==='Passe' && before[2]==='1SA';
      return latentExtVariant(pre,exactException
        ? 'Contre de réveil d’appel : exception après 1♣ – Passe – 1SA – Passe – Passe.'
        : 'Contre de réveil punitif : Chailley considère punitifs les réveils par X après les autres séquences se terminant à 1SA.',article,'?',{latent_general_v73:true});
    }
    if(/^[1-7][♣♦♥♠]$/.test(contract)){
      const article2=chailleyLatentRule('chailley_wakeup_suit');
      return latentExtVariant(pre,'Contre de réveil d’appel : la séquence adverse se termine par une couleur ; il propose les couleurs restantes.',article2,'?',{latent_general_v73:true});
    }
  }
  return [];
}
function latentChailleyGeneralNextBids(prefix){
  const out=new Set(),calls=['Passe','X','XX'];
  for(let level=1;level<=7;level++)for(const suit of ['♣','♦','♥','♠','SA'])calls.push(`${level}${suit}`);
  for(const bid of calls)if(latentChailleyGeneralVariants([...prefix,bid],prefix.length).length)out.add(bid);
  return out;
}
// V87 — nettoyage d'affichage des textes documentaires externes.
// La donnée source brute reste intacte dans external-runtime.js : seuls les textes montrés
// à l'utilisateur sont normalisés. Les renvois de mise en page (« voir page suivante »,
// « cf. plus bas », etc.) n'ont aucune valeur sémantique dans un dictionnaire interactif.
function cleanExternalDisplayText(text){
  let s=String(text||'').replace(/\s+/g,' ').trim();
  if(!s)return '';
  // Renvois parenthétiques purement documentaires.
  s=s.replace(/\s*\((?:cf\.?|voir)\s+[^)]*\)/giu,'');
  // Renvois autonomes de navigation dans la fiche papier / PDF.
  s=s.replace(/(?:^|\s)(?:Voir les développements page suivante\s*:\s*[^.!?]*(?:[.!?]|$))/giu,' ');
  s=s.replace(/(?:^|\s)(?:Pour la suite,\s*(?:voir|cf\.?)\s+[^.!?]*(?:[.!?]|$))/giu,' ');
  s=s.replace(/(?:^|\s)(?:Voir\s+(?:ci-dessus|ci-dessous|plus haut|plus bas|page suivante|les? fiches? correspondantes?)[^.!?]*(?:[.!?]|$))/giu,' ');
  s=s.replace(/(?:^|\s)(?:Cf\.\s+(?:ci-dessus|ci-dessous|plus haut|plus bas|introduction|page suivante)[^.!?]*(?:[.!?]|$))/giu,' ');
  // Restes typographiques après suppression.
  s=s.replace(/\s+([,.;:])/g,'$1').replace(/([,;:])\s*$/,'').replace(/\.{2,}/g,'.').replace(/\s+/g,' ').trim();
  s=s.replace(/(?:^|\s)(?:Nord|Sud|Est|Ouest)\s*:?\s*$/iu,'').trim();
  return s;
}
function cleanExternalContextText(text){
  const s=cleanExternalDisplayText(text);
  // Une simple mention de conformité/version est de la provenance, pas du contexte de jeu.
  if(/^Fiche mise en conformité avec le SEF\s*20\d{2}/i.test(s))return '';
  return s;
}
function externalRawVariants(ext){
  return ext?((ext._merged_variants&&ext._merged_variants.length)?ext._merged_variants:[ext]):[];
}
function externalMeaningNorm(text){
  return cleanExternalDisplayText(text).toLocaleLowerCase('fr')
    .replace(/[–—]/g,'-')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[’']/g,'').replace(/3eme/g,'3e').replace(/3ème/g,'3e')
    .replace(/(\d+)\s*(?:a|à|-)\s*(\d+)/g,'$1-$2')
    .replace(/[^a-z0-9♣♦♥♠+\-]+/g,' ').replace(/\s+/g,' ').trim();
}
function thirdColorFlavor(text){
  const n=externalMeaningNorm(text);
  if(!/3e couleur forcing/.test(n))return '';
  if(/naturelle|affirmative/.test(n))return 'natural';
  if(/artificielle|conventionnel/.test(n))return 'artificial';
  return 'unspecified';
}
function mergeThirdColorForcingMeaning(group){
  const texts=group.map(x=>cleanExternalDisplayText(x.meaning)).filter(Boolean);
  const rich=[...texts].sort((a,b)=>b.length-a.length)[0]||'';
  const joined=texts.join(' ');
  const suit=(joined.match(/avec ou sans\s*([♣♦♥♠])/iu)||[])[1]||'';
  const hm=joined.match(/(?:avec\s*)?(\d{1,2})\s*H(?:L|LD)?\s*(?:minimum|\+)?/iu);
  const h=hm?hm[1]:'';
  const nonAuto=/n[’']est pas\s*auto[- ]?forcing|non\s*auto[- ]?forcing/iu.test(joined);
  let core='3e couleur forcing artificielle';
  if(h)core+=`, ${h}H+ environ`;
  if(suit)core+=`, avec ou sans ${suit}`;
  core+=' ; demande à l’ouvreur de poursuivre sa description.';
  if(nonAuto)core+=' Non autoforcing.';

  // Conserve seulement les compléments réellement sémantiques de la version la plus riche,
  // jamais la répétition de la définition, les exemples ou les renvois de page.
  const extras=[];
  for(const raw of rich.split(/(?<=[.!?])\s+/u)){
    const t=raw.trim(); if(!t)continue;
    const n=externalMeaningNorm(t);
    if(/3e couleur forcing/.test(n))continue;
    if(/auto ?forcing/.test(n))continue;
    if(/^exemple\b/.test(n))continue;
    if(/^(?:nord|sud|est|ouest)\s*:$/.test(n))continue;
    if(/^(?:voir|cf\.|pour la suite)/.test(n))continue;
    if(!extras.includes(t))extras.push(t);
  }
  return [core,...extras].join(' ').replace(/\s+/g,' ').trim();
}
function makeMergedExternalVariant(group,meaning){
  const raws=group.flatMap(externalRawVariants);
  const base=[...group].sort((a,b)=>cleanExternalDisplayText(b.meaning).length-cleanExternalDisplayText(a.meaning).length)[0]||group[0];
  const forcingVals=[...new Set(group.map(x=>String(x.forcing||'')).filter(Boolean))];
  return {...base,meaning:meaning||cleanExternalDisplayText(base.meaning),context_excerpt:'',forcing:forcingVals.length===1?forcingVals[0]:(base.forcing||''),_merged_variants:raws,_display_merged:true};
}
function mergeExternalDisplayVariants(variants){
  const prepared=(variants||[]).map(x=>({...x,meaning:cleanExternalDisplayText(x.meaning),context_excerpt:cleanExternalContextText(x.context_excerpt)}));
  const used=new Set(),out=[];
  for(let i=0;i<prepared.length;i++){
    if(used.has(i))continue;
    const a=prepared[i],an=externalMeaningNorm(a.meaning),af=String(a.forcing||''),flavor=thirdColorFlavor(a.meaning);
    const grp=[a];used.add(i);
    for(let j=i+1;j<prepared.length;j++){
      if(used.has(j))continue;
      const b=prepared[j],bn=externalMeaningNorm(b.meaning),bf=String(b.forcing||'');
      const exact=an&&bn&&an===bn&&af===bf;
      const [shortN,longN]=an.length<=bn.length?[an,bn]:[bn,an];
      const collision=!!(a?.audit_v48?.strict_chailley_collision||b?.audit_v48?.strict_chailley_collision);
      const subsumed=!collision&&af===bf&&shortN.length>=5&&(longN===shortN||longN.startsWith(shortN+' ')||(shortN.split(' ').length>=4&&longN.includes(shortN)));
      const same3ef=flavor==='artificial'&&thirdColorFlavor(b.meaning)==='artificial'&&af===bf&&!collision;
      if(exact||subsumed||same3ef){grp.push(b);used.add(j)}
    }
    if(grp.length===1){out.push(a);continue}
    if(flavor==='artificial')out.push(makeMergedExternalVariant(grp,mergeThirdColorForcingMeaning(grp)));
    else out.push(makeMergedExternalVariant(grp,[...grp].sort((x,y)=>y.meaning.length-x.meaning.length)[0].meaning));
  }
  return out;
}
function externalVariantsForDisplayedBid(pre,index){
  if(!externalReady() || sourceIsJessOnly())return [];
  const key=v88CtxKey(pre,'extDisplay:'+index);if(V88_CACHE.extDisplay.has(key))return V88_CACHE.extDisplay.get(key);
  const ch=chailleyAllowedForMixedPath(pre)?ext19Variants(pre):[];
  const rf=sourceAllowsReferences()?ref47Variants(pre):[];
  // En mode mixte, on évite de remplacer l'ouverture Jess par une couche externe.
  if(state.mode==='4' && pre.length===1 && state.sourceMode==='mixed'){V88_CACHE.extDisplay.set(key,[]);return []}
  const direct=[...ch,...rf];
  const latent=chailleyAllowedForMixedPath(pre)?latentChailleyGeneralVariants(pre,index):[];
  const result=direct.length?mergeExternalDisplayVariants(direct):mergeExternalDisplayVariants(latent);
  V88_CACHE.extDisplay.set(key,result);return result;
}


function renderThenHydrate(){ renderAll(); }

function colorizeSuitSymbols(root=document){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode()){
    const n=walker.currentNode,p=n.parentElement;
    if(!p||['SCRIPT','STYLE','TEXTAREA','INPUT','OPTION'].includes(p.tagName))continue;
    // V55 : un symbole déjà coloré ne doit jamais être retraité lors d'un rerender.
    // Avant, chaque clic recréait/nestait des spans sur les anciennes enchères.
    if(p.closest?.('.suit-inline'))continue;
    if(/[♣♦♥♠]/.test(n.nodeValue||''))nodes.push(n);
  }
  for(const n of nodes){
    if(!n.parentNode)continue;
    const frag=document.createDocumentFragment();
    for(const part of (n.nodeValue||'').split(/([♣♦♥♠])/)){
      if(!part)continue;
      if(/[♣♦♥♠]/.test(part)&&part.length===1){
        const span=document.createElement('span');
        span.className='suit-inline '+(part==='♣'?'suit-club':part==='♦'?'suit-diamond':part==='♥'?'suit-heart':'suit-spade');
        span.textContent=part;frag.appendChild(span);
      }else frag.appendChild(document.createTextNode(part));
    }
    n.parentNode.replaceChild(frag,n);
  }
}

function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function tokClass(t){if(t==='Passe')return'pass'; if(t.includes('♣'))return'c'; if(t.includes('♦'))return'd'; if(t.includes('♥'))return'h'; if(t.includes('♠'))return's'; if(t.includes('SA'))return'nt'; return ''}
function norm(t){t=t.trim().toUpperCase().replace(/NT/g,'SA'); if(['P','PASS','PASSE'].includes(t))return'Passe'; if(t==='X'||t==='CONTRE')return'X'; if(t==='XX'||t==='SURCONTRE')return'XX'; const m=t.match(/^([1-7])(T|K|C|P|♣|♦|♥|♠|SA)$/); if(!m)return null; const mp={T:'♣',K:'♦',C:'♥',P:'♠','♣':'♣','♦':'♦','♥':'♥','♠':'♠',SA:'SA'}; return m[1]+mp[m[2]]}
// V93 — parser strict : auparavant les fragments inconnus étaient supprimés
// silencieusement ("1T toto 1K" devenait "1♣ 1♦"). On conserve parse() pour
// les appels internes, mais l'entrée manuelle utilise le diagnostic détaillé.
function manualParts(s){
  const cleaned=String(s??'').replace(/[–—→\/,;|\n]+/g,' ').replace(/\s*-\s*/g,' ').trim();
  return cleaned?cleaned.split(/\s+/):[];
}
function parseDetailed(s){
  const tokens=[],invalid=[];
  for(const raw of manualParts(s)){const bid=norm(raw); if(bid)tokens.push(bid); else invalid.push(raw)}
  return {tokens,invalid};
}
function parse(s){return parseDetailed(s).tokens}
// The four-seat mode is a real auction; the two-seat mode is a partnership
// shorthand. Never silently accept a descending contract in either mode.
function manualAuctionError(tokens,mode){
  const prefix=[];
  let contractSeat=-1, doubling=0;
  for(let i=0;i<tokens.length;i++){
    const call=tokens[i],label=`Enchère ${i+1} (${call})`;
    if(mode==='4'&&auctionIsClosed(prefix))return `${label} : la séquence est déjà terminée.`;
    if(isContractBid(call)){
      if(!legalContractContinuation(prefix,call))return `${label} : le contrat doit être supérieur au précédent.`;
      contractSeat=i;doubling=0;
    }else if(mode==='4'&&call==='X'){
      if(contractSeat<0||doubling!==0||(i-contractSeat)%2===0)return `${label} : contre non autorisé dans cette séquence.`;
      doubling=1;
    }else if(mode==='4'&&call==='XX'){
      if(contractSeat<0||doubling!==1||(i-contractSeat)%2!==0)return `${label} : surcontre non autorisé dans cette séquence.`;
      doubling=2;
    }
    prefix.push(call);
  }
  return '';
}

function setManualError(msg=''){
  const el=$('manualError'); if(!el)return;
  el.textContent=msg; el.classList.toggle('visible',!!msg);
  const input=$('manual'); if(input)input.setAttribute?.('aria-invalid',msg?'true':'false');
}
function toks(seq){return seq?seq.split(' – '):[]}
function genTok(t){const m=t.match(/^([1-7])(M|m|x)('?)$/); return m?{l:m[1],k:m[2],p:!!m[3]}:null}
function fam(k,s){if(k==='M')return ['♥','♠'].includes(s); if(k==='m')return ['♣','♦'].includes(s); if(k==='x')return ['♣','♦','♥','♠'].includes(s); return false}
function match(pattern, actual){
  if(pattern.length!==actual.length)return false; const bind={};
  for(let i=0;i<pattern.length;i++){
    const p=pattern[i], a=actual[i];
    if(p===a)continue;
    const g=genTok(p), m=a.match(/^([1-7])(♣|♦|♥|♠)$/);
    if(!g||!m||g.l!==m[1]||!fam(g.k,m[2]))return false;
    const key=g.k+(g.p?"'":'');
    if(bind[key]&&bind[key]!==m[2])return false;
    if(g.p&&bind[g.k]===m[2])return false;
    bind[key]=m[2];
  }
  return true;
}
function scenarioCamp(s){
  if(!s)return 'unknown';
  if(/^[ABCD]\s*—/.test(s))return 'us';
  if(/^[EFGHIJ]\s*—/.test(s))return 'them';
  return 'mixed';
}
function allowed(g){
  if(!sourceAllowsJess())return false;
  const req=g.requires_opponent_profile||[];
  if(req.length && !req.includes(state.opponentProfile))return false;
  if(g.hidden_v12 || g.hidden_v78_hygiene || g.hidden_v79_reconciliation || g.hidden_v83_structural_hygiene || String(g.mode)!==state.mode)return false;
  if(state.mode==='2')return true;
  // V54 : aucun sélecteur de contexte utilisateur. Routage automatique par camp,
  // adversaires supposés standard. Les familles J (systèmes adverses rares) et K
  // (perspective mixte / à trier) restent hors du parcours normal.
  if(isRareOpponentSystemScenario(g.scenario) || isMixedKScenario(g.scenario))return false;
  return scenarioCamp(g.scenario)===state.dealerCamp;
}
function allMatches(prefix){
  const k=v88CtxKey(prefix,'all');if(V88_CACHE.all.has(k))return V88_CACHE.all.get(k);
  const r=state.mode==='4'
    ? G.filter(g=>allowed(g)&&v92GroupCompleteOnDisplayedPath(g,prefix))
    : G.filter(g=>allowed(g)&&match(toks(g.sequence),prefix));
  V88_CACHE.all.set(k,r);return r;
}
function specificity(g,prefix){
  if(state.mode==='4')return v92StaticSpecificity(g);
  const p=toks(g.sequence); let score=0;
  for(let i=0;i<p.length;i++){
    if(p[i]===prefix[i]) score+=20;
    else if(/^[1-7][Mm]'?$/.test(p[i])) score+=10;
    else if(/^[1-7]x'?$/.test(p[i])) score+=5;
  }
  return score;
}
function primaryMatches(prefix){
  const all=allMatches(prefix); if(!all.length)return [];
  if(state.mode==='4'){
    const concrete=all.filter(g=>!toks(g.sequence).some(genTok));
    if(concrete.length)return preferOpponentProfile(concrete);
    const max=Math.max(...all.map(g=>specificity(g,prefix)));
    return preferOpponentProfile(all.filter(g=>specificity(g,prefix)===max));
  }
  const exact=all.filter(g=>toks(g.sequence).every((x,i)=>x===prefix[i]));
  if(exact.length)return preferOpponentProfile(exact);
  const max=Math.max(...all.map(g=>specificity(g,prefix)));
  return preferOpponentProfile(all.filter(g=>specificity(g,prefix)===max));
}
function matches(prefix){return primaryMatches(prefix)}
function genericApplicable(prefix){
  const primary=new Set(primaryMatches(prefix).map(g=>g.id));
  return allMatches(prefix).filter(g=>g.generic_rule && !primary.has(g.id) && (activeDefs(g).length || (g.decoder_notes||[]).length));
}
function activeDefs(g){return (g.definitions||[]).filter(d=>!d.exclude_from_primary_v5)}

// V65 — Hygiène de la position d'ouverture.
// Une ligne isolée dans une fiche de développement (Blackwood, Texas, etc.)
// ne doit jamais devenir une pseudo-ouverture simplement parce que sa
// séquence reconstruite ne contient qu'un appel.
function isOpeningSourcePath(path){
  const p=String(path||'');
  return p.includes('01 - Tableau des ouvertures/') || p.includes('05 - Ouverture barrage/');
}
function openingDefs(g){return activeDefs(g).filter(d=>isOpeningSourcePath(d.source_path))}
function isOpeningGroup(g){return openingDefs(g).length>0}
function openingViewGroup(g){
  const defs=openingDefs(g);
  if(!defs.length)return null;
  const paths=new Set(defs.map(d=>d.source_path).filter(Boolean));
  const keptNotes=(g.decoder_notes||[]).filter(n=>isOpeningSourcePath(n.source_path));
  const keptEvidence=(g.evidence||[]).filter(e=>isOpeningSourcePath(e.source_path));
  const keptFacts=(g.facts||[]).filter(f=>!f.source_path || isOpeningSourcePath(f.source_path));
  return {
    ...g,
    definitions:defs,
    definition_summaries:defs.map(d=>d.definition||d.raw_text||'').filter(Boolean),
    short_summary:(defs[0]?.definition||defs[0]?.raw_text||''),
    decoder_notes:keptNotes,
    evidence:keptEvidence,
    facts:keptFacts,
    conventions:(g.conventions||[]).filter(c=>{
      const name=String(c||'').toLowerCase();
      return !['blackwood','texas','drury','roudi','stayman','check-back stayman','smi','2 sur 1'].includes(name);
    })
  };
}
function summaryOf(ms){
  const out=[];
  for(const g of ms){
    // V86 : la famille 3eF dispose maintenant d'un résumé source-fermé qui prime
    // sur les fragments bruts et sur la clarification V85 de la seule 4e couleur.
    if(g.pedagogy_v86?.summary){
      if(!out.includes(g.pedagogy_v86.summary))out.push(g.pedagogy_v86.summary);
      continue;
    }
    // V85 : lorsqu'une clarification pédagogique est adossée à la source,
    // elle remplace à l'affichage le fragment brut trop cryptique, sans modifier la preuve source.
    if(g.pedagogy_v85?.summary){
      if(!out.includes(g.pedagogy_v85.summary))out.push(g.pedagogy_v85.summary);
      continue;
    }
    for(const s of (g.definition_summaries||[])){
      const shown=cleanExternalDisplayText(s);
      if(shown && !out.includes(shown) && !/^Séquence présente sans définition/.test(shown)) out.push(shown)
    }
    if(!out.length && g.fallback_v12?.meaning){const shown=cleanExternalDisplayText(g.fallback_v12.meaning);if(shown&&!out.includes(shown))out.push(shown)}
    if(!out.length && g.structural_v13?.text){const shown=cleanExternalDisplayText(g.structural_v13.text);if(shown&&!out.includes(shown))out.push(shown)}
  }
  return out;
}

function normalizeSummaryText(s){
  return (s||'')
    .replace(/[–—]/g,'-')
    .replace(/\s+/g,' ')
    .trim();
}
function summaryLeadKey(s){
  const txt = normalizeSummaryText(s);
  const head = txt.split(/[;,]/)[0].trim();
  const m = head.match(/^((?:[♣♦♥♠]\s*)?\d+\+?|(?:\d+\s*-\s*\d+|\d+\+?)\s*H(?:L|LD|DH)?|(?:\d+\s*-\s*\d+|\d+\+?)\s*HL)/i);
  return (m ? m[1] : head.slice(0,18)).replace(/\s+/g,'').toLowerCase();
}
function summaryScore(s){
  let score = normalizeSummaryText(s).length;
  if(/\bcf\b/i.test(s)) score -= 30;
  if(/souvent|parfois|avec|sans|rég|régulier|forcing|naturel|texas|cue/i.test(s)) score += 10;
  return score;
}
function escapeSummaryRegex(s){return String(s||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
function mergeCompactSummaryQualifiers(list){
  const arr=[...(list||[])].map(normalizeSummaryText).filter(Boolean),drop=new Set();
  for(let i=0;i<arr.length;i++){
    const compact=arr[i],m=compact.match(/^([A-Za-zÀ-ÖØ-öø-ÿ]{2,12})\s*([♣♦♥♠])$/u);
    if(!m)continue;
    const base=m[1],full=base+m[2],fullLow=full.toLowerCase();
    // Cas 1 : la ligne longue commence déjà par le libellé complet (ex. Tx♣ : ...).
    // La ligne courte n'apporte alors strictement rien.
    let exact=-1;
    for(let j=0;j<arr.length;j++){
      if(i===j)continue;
      const t=arr[j],tl=t.toLowerCase();
      if(t.length<=compact.length+3)continue;
      if(tl.startsWith(fullLow)||tl.startsWith(fullLow+' ')||tl.startsWith(fullLow+':')||tl.startsWith(fullLow+',')){exact=j;break}
    }
    if(exact>=0){drop.add(i);continue}

    // Cas 2 : le libellé court précise une notion déjà écrite sans sa couleur.
    // Ex. "BW♣" + "est un BW mais..." => "est un BW♣ mais...".
    // Garde-fous : phrase suffisamment développée, occurrence non parenthétique,
    // et pas de négation immédiate devant la notion à enrichir.
    const re=new RegExp(`(^|[^A-Za-zÀ-ÖØ-öø-ÿ])(${escapeSummaryRegex(base)})(?=[^A-Za-zÀ-ÖØ-öø-ÿ]|$)`,'i');
    let best=-1;
    for(let j=0;j<arr.length;j++){
      if(i===j)continue;
      const t=arr[j];
      if(t.length<compact.length+12||t.split(' ').length<5||t.includes(full))continue;
      const mm=t.match(re);if(!mm)continue;
      const pos=mm.index+(mm[1]?.length||0);
      if(t[pos-1]==='('&&t[pos+base.length]===')')continue;
      const left=t.slice(Math.max(0,pos-12),pos).toLowerCase();
      if(/(?:pas|sans|non)\s+(?:un\s+|de\s+|d['’])?$/.test(left))continue;
      if(best<0||t.length>arr[best].length)best=j;
    }
    if(best>=0){arr[best]=arr[best].replace(re,(all,pfx)=>pfx+full);drop.add(i)}
  }
  return arr.filter((_,i)=>!drop.has(i));
}
function refineSummaries(list){
  const cleaned = [...new Set(mergeCompactSummaryQualifiers(list))];
  return cleaned.filter((s,i,arr)=>{
    const lead = summaryLeadKey(s);
    const score = summaryScore(s);
    const shortish = normalizeSummaryText(s).split(' ').length <= 4;
    return !arr.some((t,j)=>{
      if(i===j) return false;
      if(summaryLeadKey(t)!==lead) return false;
      if(summaryScore(t) <= score) return false;
      const tn = normalizeSummaryText(t).toLowerCase();
      const sn = normalizeSummaryText(s).toLowerCase();
      return /\bcf\b/i.test(s) || shortish || tn.includes(sn);
    });
  }).sort((a,b)=>summaryScore(b)-summaryScore(a));
}
function factsOf(ms){
  const seen=new Set(), out=[];
  for(const g of ms){ for(const f of (g.facts||[])){ const k=[f.type,f.label,f.origin,f.relation].join('|'); if(!seen.has(k)){ seen.add(k); out.push(f) } } }
  return out;
}
function conventionsOf(ms){
  const base=ms.flatMap(g => g.conventions||[]);
  for(const g of ms){
    if(g.pedagogy_v86?.badges)base.push(...g.pedagogy_v86.badges);
    else if(g.pedagogy_v85)base.push('3e couleur forcing','4e couleur',g.pedagogy_v85.variant==='chère'?'4e couleur chère':'4e couleur économique');
  }
  return [...new Set(base)];
}
function notesOf(ms){
  const seen=new Set(),out=[];
  for(const g of ms)for(const n of (g.decoder_notes||[])){
    const k=[n.text,n.source_path,n.paragraph_index,n.relation].join('|');
    if(!seen.has(k)){seen.add(k);out.push(n)}
  }
  return out;
}

// V50: la carte principale reste volontairement stricte.
// Une note de contexte venant d'un autre paragraphe ne doit jamais contaminer
// la signification directe de l'enchère sélectionnée. Elle reste consultable
// dans la vue expert / les sources.
function directSourceKeys(ms){
  const keys=new Set();
  for(const g of ms)for(const d of activeDefs(g)){
    if(d.role_v48==='continuation_rule')continue;
    if(d.source_path)keys.add((d.source_path||'')+'#'+(d.paragraph_index??''));
  }
  return keys;
}
function mainCardNotes(ms){
  const direct=directSourceKeys(ms);
  return notesOf(ms).filter(n=>{
    if(n.relation && n.relation!=='selected_bid')return false;
    if(n.origin==='explicit')return true;
    return direct.has((n.source_path||'')+'#'+(n.paragraph_index??''));
  });
}
function mainCardFacts(ms){
  const direct=directSourceKeys(ms);
  return factsOf(ms).filter(f=>{
    if(f.relation && f.relation!=='selected_bid')return false;
    if(f.origin==='explicit')return true;
    return direct.has((f.source_path||'')+'#'+(f.paragraph_index??''));
  });
}
function qualityOf(ms){
  const qs=ms.map(g=>g.decoder_quality).filter(Boolean);
  if(!qs.length)return {level:'Non évaluée',score:null};
  const score=Math.round(qs.reduce((a,q)=>a+(q.score||0),0)/qs.length);
  const order=['Pauvre','À enrichir','Correcte','Riche'];
  const level=order[Math.min(order.length-1,Math.max(0,Math.floor(score/25)))];
  return {score,level};
}
function qClass(level){return level==='Riche'?'q-rich':level==='Correcte'?'q-ok':level==='À enrichir'?'q-enrich':'q-poor'}
function reviewInfo(ms){
  const rs=ms.map(g=>g.review_v12).filter(r=>r&&r.reviewed); if(!rs.length)return null;
  const order=['needs_arbitration_or_uncertain_source','no_reliable_definition_found','context_node_without_selected_bid_definition','covered_by_generic_rule','source_concise_but_faithful','enriched_or_definition_recovered','direct_definition_sufficient'];
  rs.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)); return rs[0];
}
function reviewStyle(status){
  if(status==='needs_arbitration_or_uncertain_source'||status==='no_reliable_definition_found')return 'warn';
  if(status==='enriched_or_definition_recovered'||status==='direct_definition_sufficient')return 'good';
  return 'info';
}
function reviewLabel(status){return ({
  enriched_or_definition_recovered:'Enrichie / définition récupérée',source_concise_but_faithful:'Source concise mais fidèle',direct_definition_sufficient:'Définition directe suffisante',covered_by_generic_rule:'Couverte par une règle générale',context_node_without_selected_bid_definition:'Contexte sans définition spécifique',no_reliable_definition_found:'Aucune définition fiable trouvée',needs_arbitration_or_uncertain_source:'Source à arbitrer / incertaine',extraction_artifact_quarantined:'Artefact d’extraction masqué'
})[status]||status}
function glossaryOf(ms){const out=[],seen=new Set();for(const g of ms)for(const x of (g.glossary_v12||[])){if(!seen.has(x.abbr)){seen.add(x.abbr);out.push(x)}}return out}


function structuralInfo(ms){
  const arr=ms.map(g=>g.structural_v13).filter(Boolean);
  return arr.length?arr[0]:null;
}
function arbitrationInfo(ms){
  const arr=ms.map(g=>g.arbitration_v13).filter(Boolean);
  if(!arr.length)return null;
  arr.sort((a,b)=>(a.status||'').startsWith('needs_')?-1:1);
  return arr[0];
}
function sourceContextInfo(ms){
  const out=[],seen=new Set();
  for(const g of ms)for(const x of (g.source_context_v13||[])){
    const k=[x.source_path,x.paragraph_index,x.text].join('|');
    if(!seen.has(k)){seen.add(k);out.push(x)}
  }
  return out;
}

function oppositeModeInfo(prefix){
  const other=state.mode==='2'?'4':'2';
  const groups=G.filter(g=>String(g.mode)===other && match(toks(g.sequence),prefix));
  if(!groups.length)return null;
  const exact=groups.filter(g=>toks(g.sequence).every((x,i)=>x===prefix[i]));
  const use=exact.length?exact:groups;
  const here=summaryOf(primaryMatches(prefix)).join(' | '), there=summaryOf(use).join(' | ');
  if(!there || here===there)return null;
  return {mode:other,summary:summaryOf(use)[0]||'',count:use.length};
}

function isConflict(ms){return ms.some(g => g.semantic_flags?.to_compare || g.semantic_flags?.strong_conflict)}

function seats(){
  if(state.mode==='2')return ['Ouvreur','Répondant'];
  return state.dealerCamp==='us'?['Nous','Eux','Nous','Eux']:['Eux','Nous','Eux','Nous'];
}
function renderNotice(){
  const sourceNote=sourceIsChailleyOnly()?' · <b>mode Chailley uniquement</b>':sourceIsJessOnly()?' · <b>Jess uniquement</b>':sourceIsReferenceOnly()?' · <b>références uniquement</b>':'';
  const ctx=state.mode==='4'&&state.scenario!=='*'?` · contexte : <b>${esc(state.scenario)}</b>`:'';
  const prof=state.mode==='4'&&state.opponentProfile!=='standard'?` · système adverse : <b>${esc(opponentProfileLabels[state.opponentProfile]||state.opponentProfile)}</b>`:'';
  const mixedWarn=state.mode==='4'&&isMixedKScenario(state.scenario)?' <span class="mixedKWarning">Perspective K non normalisée : lecture expert uniquement.</span>':'';
  $('modeNotice').innerHTML=((state.mode==='2'
    ? '<strong>Séquence à 2</strong> · sans intervention adverse'
    : `<strong>Séquence à 4</strong> · donneur : ${state.dealerCamp==='us'?'nous':'eux'}`)+ctx+prof+sourceNote)+mixedWarn;
}
function renderAuction(){
  const hs=seats(), cls=state.mode==='2'?'two':'four';
  const head=$('auctionHead'), wrap=$('auctionCols');
  head.className='auctionHead '+cls;
  wrap.className='auctionCols '+cls;

  // V55 : les sièges et colonnes ne sont reconstruits que si la structure change
  // (passage 2 joueurs <-> 4 joueurs). Un clic d'enchère ne détruit plus l'existant.
  const headKey=hs.join('|');
  if(head.dataset.layoutKey!==headKey){
    head.replaceChildren(...hs.map(label=>{const d=document.createElement('div');d.className='seat';d.textContent=label;return d}));
    head.dataset.layoutKey=headKey;
  }
  if(wrap.children.length!==hs.length || wrap.dataset.layoutKey!==headKey){
    wrap.replaceChildren(...hs.map(()=>{const d=document.createElement('div');d.className='auctionCol';return d}));
    wrap.dataset.layoutKey=headKey;
  }

  const desiredByCol=hs.map(()=>[]);
  state.seq.forEach((b,i)=>desiredByCol[i%hs.length].push({b,i}));
  const existing=new Map([...wrap.querySelectorAll('button.bid[data-idx]')].map(b=>[+b.dataset.idx,b]));
  const keep=new Set();

  desiredByCol.forEach((items,colIdx)=>{
    const col=wrap.children[colIdx], nodes=[];
    for(const x of items){
      let btn=existing.get(x.i);
      if(!btn){
        btn=document.createElement('button');
        btn.type='button';
        btn.className='bid';
        btn.dataset.idx=String(x.i);
        btn.addEventListener('click',()=>{state.selected=+btn.dataset.idx;renderAll()});
      }
      keep.add(x.i);
      const bidKey=x.b;
      if(btn.dataset.bidKey!==bidKey){
        btn.textContent=x.b;
        btn.dataset.bidKey=bidKey;
        colorizeSuitSymbols(btn);
      }
      btn.className=`bid ${tokClass(x.b)} ${ownerToneClass(x.i)} ${state.selected===x.i?'sel':''}`;
      const pre=state.seq.slice(0,x.i+1), txt=effectiveSummary(pre)||'Aucune définition indexée';
      if(btn.title!==txt)btn.title=txt;
      nodes.push(btn);
    }
    // Ne touche à l'ordre DOM que s'il est réellement différent.
    // Sur un ajout normal, toutes les anciennes enchères restent strictement en place.
    nodes.forEach((btn,pos)=>{
      const here=col.children[pos]||null;
      if(here!==btn)col.insertBefore(btn,here);
    });
  });
  for(const [idx,btn] of existing)if(!keep.has(idx))btn.remove();
}
function renderHero(){
  if(state.selected===null || !state.seq.length){ 
    $('hero').innerHTML = `<div><h2>Commence une séquence</h2><div class="seqTrail"><span class="trailBtn active">Aucune enchère</span></div></div><div class="bigBadge">?</div>`;
    return;
  }
  const pre=state.seq.slice(0,state.selected+1), bid=state.seq[state.selected];
  $('hero').innerHTML = `<div>
    <h2>Signification de ${esc(bid)}</h2>
    <div style="margin-top:4px;color:var(--muted);font-size:13px">${esc(pre.join(' – '))}</div>
    <div class="seqTrail">${
      state.seq.map((t,i)=>`<button class="trailBtn ${i===state.selected?'active':''} ${tokClass(t)}" data-trail="${i}" type="button">${esc(t)}</button>`).join('')
    }</div>
  </div>
  <div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div>`;
  document.querySelectorAll('[data-trail]').forEach(b=>b.addEventListener('click',()=>{state.selected=+b.dataset.trail;renderAll()}));
}

function isChailleyExternal(ext){
  const src=(ext?.source||'').trim();
  return /^chailley(?:\s|$|[—–-])/i.test(src) || externalSourceLabel(ext).toLowerCase()==='chailley';
}
function isDirectChailleyFiche(ext){
  // Le mode Chailley strict doit montrer les nœuds réellement importés des fiches,
  // pas les anciennes synthèses/analogies ajoutées avant l'import intégral V31.
  return isChailleyExternal(ext) && !!(ext?.bulk_chailley_v31 || ext?.source_file);
}
function filterExternalSource(variants){
  return sourceIsChailleyOnly()?variants.filter(isDirectChailleyFiche):variants;
}
function ext19Variants(seq){
  const raw=(window.EXT19||{})[seq.join(' – ')]||null;
  if(!raw)return [];
  const variants=filterExternalSource(Array.isArray(raw)?raw:[raw]);
  if(state.mode==='2')return variants.filter(x=>x.scope==='mode2');
  if(sourceIsChailleyOnly() && seq.length===1){
    const opening=variants.filter(x=>x.scope==='mode2');
    if(opening.length)return opening;
  }
  const wanted=state.dealerCamp==='us'?'mode4_us':'mode4_them';
  const specific=variants.filter(x=>x.scope===wanted);
  if(specific.length)return specific;
  return variants.filter(x=>x.scope==='mode4_any');
}
function ext19(seq){
  const arr=ext19Variants(seq);
  return arr.length?arr[0]:null;
}
function ref47Variants(seq){
  const raw=(REF47||{})[seq.join(' – ')]||null;
  if(!raw)return [];
  const variants=Array.isArray(raw)?raw:[raw];
  if(state.mode==='2')return variants.filter(x=>x.scope==='mode2');
  const wanted=state.dealerCamp==='us'?'mode4_us':'mode4_them';
  const specific=variants.filter(x=>x.scope===wanted);
  if(specific.length)return specific;
  return variants.filter(x=>x.scope==='mode4_any');
}
function jessDefinitionMeaningText(d){
  const direct=cleanExternalDisplayText(String(d?.definition||'').trim());
  if(direct)return direct;
  let raw=String(d?.raw_text||'').trim();
  // V81 browser gate: une ligne source qui ne contient que la chaîne d'enchères
  // (ex. « 1♠ 2♥ / 3♦ ») est un nœud de contexte, pas une signification.
  const sequenceOnly=raw.replace(/[–—→\/,;|\n-]+/g,' ').trim().split(/\s+/).filter(Boolean);
  if(sequenceOnly.length && sequenceOnly.every(tok=>norm(tok)!==null))return '';
  raw=raw.replace(/^(?:Passe|X|XX|[1-7](?:♣|♦|♥|♠|SA))\s*/,'').trim();
  return cleanExternalDisplayText(raw);
}
function jessGroupHasUsableMeaning(g){
  if(!g || g.hidden_v78_hygiene || g.hidden_v79_reconciliation || g.hidden_v83_structural_hygiene)return false;
  if(activeDefs(g).some(d=>jessDefinitionMeaningText(d)))return true;
  if((g.definition_summaries||[]).some(x=>String(x||'').trim()) && activeDefs(g).length)return true;
  return !!String(g.structural_v13?.text||'').trim();
}
function jessHasMeaning(ms){
  return (ms||[]).some(jessGroupHasUsableMeaning);
}
function jessMeaningIsUnavailable(text){
  const s=String(text||'').trim().toLowerCase();
  return /^(?:n[’']existe pas\b|n[’']est plus utilis[eé]\b|ne se joue pas\b|pas utilis[eé]\b|interdit\b|impossible\b|indisponible\b)/i.test(s);
}
function jessGroupUnavailable(g){
  const defs=activeDefs(g).map(d=>d.definition||d.raw_text||'').filter(x=>String(x).trim());
  const sums=(g?.definition_summaries||[]).filter(x=>String(x).trim());
  const texts=defs.length?defs:sums;
  if(texts.length){
    const positive=texts.some(x=>!jessMeaningIsUnavailable(x));
    if(positive)return false; // V76 : conflit mixte => Jess reste visible et le conflit est signalé.
    return texts.every(jessMeaningIsUnavailable);
  }
  return !!g?.semantic_flags?.unavailable;
}
function jessUnavailableOnly(ms){
  const meaningful=ms.filter(g=>activeDefs(g).length||(g.definition_summaries||[]).length||g?.semantic_flags?.unavailable);
  return meaningful.length>0 && meaningful.every(jessGroupUnavailable);
}
function effectiveExternalOverride(seq,ms){
  if(!externalReady())return [];
  const exts=externalVariantsForDisplayedBid(seq,seq.length-1);
  return exts.length && jessUnavailableOnly(ms) ? exts : [];
}
function effectiveSummary(seq){
  const index=seq.length-1,ms=jessMatchesForDisplayedBid(seq,index);
  const actor=actorCampAt(index);
  const gen=(state.mode==='4'&&seq.length===1)?genericApplicableMode2(seq):genericApplicable(seq);
  // Tant que Jess sait répondre pour notre camp (définition directe OU règle générale),
  // aucun gros runtime externe n'est parsé.
  if(!sourceIsExternalOnly() && !(state.mode==='4' && actor==='them' && seq.length>1) && jessHasMeaning(ms) && !jessUnavailableOnly(ms)){
    return refineSummaries(summaryOf(ms))[0]||'Aucune définition';
  }
  if(!sourceIsExternalOnly() && !(state.mode==='4' && actor==='them' && seq.length>1) && !jessHasMeaning(ms) && gen.length){
    return refineSummaries(summaryOf(gen))[0]||'Règle générale Jess';
  }
  const opponentJessPath=(state.mode==='4' && actor==='them' && seq.length>1 && !sourceIsExternalOnly() && jessPathMatches(seq));
  if(!externalReady()){
    ensureExternalLoaded();
    if(opponentJessPath){
      return seq[index]==='Passe'
        ? 'Passe adverse : le silence est compatible avec une branche Jess documentée.'
        : 'Enchère adverse attestée dans une branche Jess ; son sens reste un contexte adverse, pas une définition Jess de notre camp.';
    }
    return 'Chargement du complément…';
  }
  const exts=externalVariantsForDisplayedBid(seq,index);
  if(sourceIsChailleyOnly())return exts.length?(exts[0].meaning||''):'Aucune définition Chailley';
  if(sourceIsReferenceOnly())return exts.length?(exts[0].meaning||''):'Aucune définition FFB/ClaireBridge';
  if(state.mode==='4' && actor==='them' && seq.length>1){
    if(exts.length)return exts[0].meaning||'';
    if(opponentJessPath){
      return seq[index]==='Passe'
        ? 'Passe adverse : le silence est compatible avec une branche Jess documentée.'
        : 'Enchère adverse attestée dans une branche Jess ; son sens reste un contexte adverse, pas une définition Jess de notre camp.';
    }
    return 'Aucune définition adverse suffisamment sûre';
  }
  const override=exts.length && jessUnavailableOnly(ms) ? exts : [];
  if(override.length)return override[0].meaning||'';
  if(jessHasMeaning(ms))return refineSummaries(summaryOf(ms))[0]||'Aucune définition';
  if(exts.length)return exts[0].meaning||'';
  return 'Aucune définition';
}

function normMeaningText(s){
  return (s||'')
    .toLowerCase()
    .replace(/[’'“”«»]/g,'')
    .replace(/[–—]/g,'-')
    .replace(/[^\p{L}\p{N}♣♦♥♠+\-]+/gu,' ')
    .replace(/\s+/g,' ')
    .trim();
}
function materiallyDifferentFromMain(noteText,mainTexts){
  const n=normMeaningText(noteText);
  if(!n)return false;
  for(const m0 of (mainTexts||[])){
    const m=normMeaningText(m0);
    if(!m)continue;
    if(n===m)return false;
    if(n.length>20 && m.includes(n))return false;
    if(m.length>20 && n.includes(m) && n.length <= m.length*1.22)return false;
    const nw=n.split(' ').filter(Boolean), mw=m.split(' ').filter(Boolean);
    if(nw.length>=4 && mw.length>=4){
      const a=new Set(nw),b=new Set(mw);
      const common=[...a].filter(x=>b.has(x)).length;
      const ratio=common/Math.max(1,Math.min(a.size,b.size));
      if(ratio>=0.88 && Math.abs(n.length-m.length)<35)return false;
    }
  }
  return true;
}

function externalSourceLabel(ext){
  const raw=(ext&&ext.source?String(ext.source):'Source externe').trim();
  if(!raw)return 'Source externe';
  const parts=raw.split(/\s+[—–]\s+/);
  return (parts[0]||raw).trim()||'Source externe';
}
function externalSourceLabels(exts){
  const raw=(exts||[]).flatMap(externalRawVariants);
  return [...new Set(raw.map(externalSourceLabel).filter(Boolean))];
}
function sourceBadgeClassFromLabel(label){
  const s=String(label||'').toLowerCase();
  if(s.includes('chailley')) return 'chailley';
  if(s.includes('référ')||s.includes('reference')) return 'reference';
  return 'external';
}
function externalBadgesHtml(exts){
  const labels=externalSourceLabels(exts);
  return labels.map(label=>`<span class="fact conv sourceTag ${sourceBadgeClassFromLabel(label)}">${esc(label)}</span>`).join('');
}

function externalSourceHtml(ext){
  const label=esc(ext?.source||'Source externe');
  const page=ext?.source_page?` · p. ${esc(ext.source_page)}`:'';
  if(ext?.source_url)return `<a class="sourceLink" href="${esc(ext.source_url)}" target="_blank" rel="noopener">${label}${page}</a>`;
  return `<span>${label}${page}</span>`;
}
function auditBadgeHtml(ms){
  const states=[...new Set((ms||[]).map(g=>g?.audit_v48?.status).filter(Boolean))];
  if(states.includes('human_arbitration'))return '<span class="auditBadge arbitration">Arbitrage humain</span>';
  if(states.includes('documented_multimeaning'))return '<span class="auditBadge multi">Bivalence documentée</span>';
  if(states.length)return '<span class="auditBadge validated">Vérifié ✓</span>';
  return '';
}
function externalBadgeLabel(exts,prefix=''){
  const labels=externalSourceLabels(exts);
  const core=labels.length===1?labels[0]:(labels.length>1?'Sources externes':'Source externe');
  return prefix?`${prefix} · ${core}`:core;
}
function suppressedContextHtml(hiddenProfiles){ return ''; }
function forcingFromJess(ms){
  const vals=new Set(); for(const g of ms){const f=g.semantic_flags||{};if(f.forcing||f.game_forcing)vals.add('F');if(f.non_forcing)vals.add('NF')}
  return vals.size===1?[...vals][0]:(vals.size>1?'MIXED':'?');
}
function forcingFromExternal(exts){
  const vals=new Set((exts||[]).map(x=>x.forcing).filter(x=>x==='F'||x==='NF'));
  return vals.size===1?[...vals][0]:(vals.size>1?'MIXED':'?');
}
function externalCollisionWarning(exts){
  const collided=(exts||[]).flatMap(externalRawVariants).filter(x=>x?.audit_v48?.strict_chailley_collision);
  if(!collided.length)return '';
  const cats=[...new Set(collided.map(x=>x.audit_v48.strict_chailley_collision_category).filter(Boolean))];
  const historical=cats.includes('historical_version_collision');
  const msg=historical
    ?'Les fiches Chailley contiennent ici des versions historiques incompatibles (notamment SEF 2018 / SEF 2024). Les variantes sont toutes affichées : aucune n’est choisie silencieusement.'
    :'La même fiche Chailley rattache ici plusieurs contextes incompatibles à cette séquence compacte. Les variantes sont toutes affichées : aucune n’est choisie silencieusement.';
  return `<div class="sourceConflict"><b>Collision interne Chailley détectée :</b> ${esc(msg)}</div>`;
}
function internalJessCollisionWarning(ms){
  const strong=(ms||[]).filter(g=>g?.semantic_flags?.strong_conflict);
  if(!strong.length)return '';
  const src=[...new Set(strong.flatMap(g=>(g.definitions||[]).map(d=>d.source_path).filter(Boolean)))];
  const detail=src.length>1?' Des sources Jess différentes donnent ici des sens incompatibles.':' La fiche Jess marque elle-même ce point comme contradictoire / à revoir.';
  return `<div class="sourceConflict"><b>Conflit Jess à arbitrer :</b>${esc(detail)} Aucune variante n’est écartée silencieusement.</div>`;
}
function comparisonWarning(ms,exts){
  if(!ms.length||!exts.length||state.sourceMode!=='mixed')return '';
  const jf=forcingFromJess(ms),ef=forcingFromExternal(exts);
  const internal=ms.some(g=>g.semantic_flags?.strong_conflict);
  if(jf!=='?'&&ef!=='?'&&jf!==ef)return `<div class="sourceConflict"><b>Écart détecté :</b> Jess indique ${esc(jf)} tandis qu’une source externe indique ${esc(ef)}. Jess reste prioritaire dans ce mode.</div>`;
  if(internal)return `<div class="sourceConflict"><b>À arbitrer :</b> plusieurs définitions Jess sont en conflit fort sur cette position.</div>`;
  return '';
}
function compactJessSourcesHtml(groups, extraGroups=[]){
  const rows=[],seen=new Set();
  const add=(path,paragraph)=>{
    if(!path)return;
    const key=String(path)+'|'+String(paragraph??'');
    if(seen.has(key))return; seen.add(key);
    rows.push(`<div class="meaningSourceLine"><span class="meaningSourceKind">Jess</span> · ${esc(path)}${paragraph!==undefined&&paragraph!==null?` · §${esc(paragraph)}`:''}</div>`);
  };
  for(const g of [...(groups||[]),...(extraGroups||[])]){
    for(const d of activeDefs(g)) add(d.source_path,d.paragraph_index);
    if(!activeDefs(g).length){
      for(const x of (g.source_context_v13||[])) add(x.source_path,x.paragraph_index);
    }
  }
  return rows.length?`<div class="meaningSources"><div class="meaningSourcesLabel">Sources</div>${rows.join('')}</div>`:'';
}
function compactExternalSourcesHtml(exts){
  const rows=[],seen=new Set();
  const raw=(exts||[]).flatMap(externalRawVariants);
  for(const x of raw){
    const key=[x.source_url||'',x.source||'',x.source_page||'',x.source_file||''].join('|');
    if(seen.has(key))continue;seen.add(key);
    const link=externalSourceHtml(x);
    const file=x.source_file?` · ${esc(x.source_file)}`:'';
    rows.push(`<div class="meaningSourceLine">${link}${file}</div>`);
  }
  return rows.length?`<div class="meaningSources"><div class="meaningSourcesLabel">Sources</div>${rows.join('')}</div>`:'';
}
function renderEssential(){
  if(state.selected===null){$('essentialCard').innerHTML='<div class="empty">Construis une séquence pour afficher la signification.</div>';return}
  const pre=state.seq.slice(0,state.selected+1),bid=state.seq[state.selected],actor=actorCampAt(state.selected);
  const ms=jessMatchesForDisplayedBid(pre,state.selected);
  const hiddenProfiles=hiddenSpecialProfilesForSequence(pre);
  const preGenerics=(state.mode==='4'&&pre.length===1)?genericApplicableMode2(pre):genericApplicable(pre);
  const actorNeedsExternal=(state.mode==='4' && actor==='them' && pre.length>1);
  const jessUsable=(jessHasMeaning(ms) && !jessUnavailableOnly(ms)) || (!jessHasMeaning(ms) && preGenerics.length>0);
  if((actorNeedsExternal || !jessUsable || sourceIsExternalOnly()) && !externalReady()){
    ensureExternalLoaded();
    $('essentialCard').innerHTML=`<div class="meaningHead"><div><h2 class="meaningTitle">Signification de ${esc(bid)}</h2></div><div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div></div><div class="empty">Chargement du complément externe…</div>`;
    return;
  }
  const exts=externalReady()?externalVariantsForDisplayedBid(pre,state.selected):[];

  if(state.mode==='4' && actor==='them' && pre.length>1){
    if(exts.length){
      const cards=exts.slice(0,8).map((ext,i)=>`<div class="extVariant"><div class="primaryMeaning">${esc(ext.meaning)}</div><div class="extVariantMeta">${ext.forcing?`<span class="fact">${esc(ext.forcing)}</span>`:''}${ext.alert?`<span class="fact conv">Alertable</span>`:''}${ext._display_merged?`<span class="extCount">${externalRawVariants(ext).length} sources concordantes</span>`:(exts.length>1?`<span class="extCount">variante ${i+1}/${exts.length}</span>`:'')}</div></div>`).join('');
      $('essentialCard').innerHTML=`<div class="meaningHead"><div><h2 class="meaningTitle">Signification de ${esc(bid)}</h2></div><div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div></div><div class="factCloud">${externalBadgesHtml(exts)}</div><div class="extVariants">${cards}</div>${externalCollisionWarning(exts)}${suppressedContextHtml(hiddenProfiles)}${compactExternalSourcesHtml(exts)}`;
    }else{
      $('essentialCard').innerHTML=`<div class="meaningHead"><h2 class="meaningTitle">Signification de ${esc(bid)}</h2><div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div></div><div class="empty">Aucune signification adverse suffisamment sûre n’est documentée ici.</div>`;
    }
    return;
  }

  const jess=jessHasMeaning(ms),override=effectiveExternalOverride(pre,ms);
  if((!jess && exts.length)||override.length){
    const shownExts=override.length?override:exts;
    const cards=shownExts.slice(0,8).map((ext,i)=>`<div class="extVariant"><div class="primaryMeaning">${esc(ext.meaning)}</div><div class="extVariantMeta">${ext.forcing?`<span class="fact">${esc(ext.forcing)}</span>`:''}${ext.alert?`<span class="fact conv">Alertable</span>`:''}${ext._display_merged?`<span class="extCount">${externalRawVariants(ext).length} sources concordantes</span>`:(shownExts.length>1?`<span class="extCount">variante ${i+1}/${shownExts.length}</span>`:'')}</div>${ext.context_excerpt?`<div class="extContext">${esc(ext.context_excerpt)}</div>`:''}</div>`).join('');
    const sourceLabels=externalSourceLabels(shownExts);
    const sourcePhrase=sourceLabels.length===1?sourceLabels[0]:'une source externe';
    const conflictNote=override.length?`<div class="sourceConflict"><b>Écart de système :</b> Jess marque cette enchère « indisponible / n’existe pas », mais ${esc(sourcePhrase)} documente explicitement la séquence. La définition externe est donc affichée avec sa provenance.</div>`:'';
    $('essentialCard').innerHTML=`<div class="meaningHead"><div><h2 class="meaningTitle">Signification de ${esc(bid)}</h2></div><div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div></div><div class="factCloud">${externalBadgesHtml(shownExts)}</div><div class="extVariants">${cards}</div>${externalCollisionWarning(shownExts)}${conflictNote}${suppressedContextHtml(hiddenProfiles)}${compactExternalSourcesHtml(shownExts)}`;
    return;
  }

  const generics=preGenerics;
  const summaries=refineSummaries(summaryOf(ms)),facts=mainCardFacts(ms),conventions=conventionsOf(ms),allNotes=mainCardNotes(ms),structural=structuralInfo(ms);
  const mainTexts=summaries.length?summaries:(structural?.text?[structural.text]:[]);
  const notes=allNotes.filter(n=>materiallyDifferentFromMain(n.text,mainTexts));
  const hasDirect=ms.some(g=>activeDefs(g).length),filteredFacts=facts.slice(0,16);
  const cats=['promise','denial','possibility','exception','priority','obligation','forcing','consequence'];
  const labels={promise:'Promet / garantit',denial:'Dénie / exclut',possibility:'Peut contenir / autorise',exception:'Exception / nuance',priority:'Priorité',obligation:'Règle',forcing:'Forcing',consequence:'Conséquence'};
  let groups='',shown=new Set();
  for(const cat of cats){const ns=notes.filter(n=>n.display_tier==='essential'&&(n.categories||[]).includes(cat)&&!shown.has(n.text));if(!ns.length)continue;ns.slice(0,6).forEach(n=>shown.add(n.text));groups+=`<div class="ruleGroup"><div class="ruleGroupHead">${labels[cat]}</div>${ns.slice(0,6).map(n=>`<div class="ruleText">${esc(cleanExternalDisplayText(n.text))}</div>`).join('')}</div>`}
  let genericHtml='';const fallback=ms.find(g=>g.fallback_v12)?.fallback_v12;
  if(!hasDirect&&fallback?.meaning)genericHtml=`<div class="generalRule"><div class="generalRuleHead">Règle générale Jess applicable</div><div class="generalRuleText">${esc(fallback.meaning)}</div></div>`;
  else if(!hasDirect&&generics.length){const gs=refineSummaries(summaryOf(generics));genericHtml=`<div class="generalRule"><div class="generalRuleHead">Règle générale Jess applicable</div>${gs.slice(0,2).map(x=>`<div class="generalRuleText">${esc(x)}</div>`).join('')}</div>`}
  const directHtml=hasDirect&&summaries.length?`<div class="primaryMeaning">${summaries.map(esc).join('<br>')}</div>`:structural?.text?`<div class="primaryMeaning">${esc(structural.text)}</div>`:summaries.length?`<div class="primaryMeaning">${summaries.map(esc).join('<br>')}</div>`:'<div class="empty">Aucune signification suffisamment sûre n’est documentée ici.</div>';
  const ped86=ms.find(g=>g.pedagogy_v86)?.pedagogy_v86||null;
  const ped85=ms.find(g=>g.pedagogy_v85)?.pedagogy_v85||null;
  const pedagogyHtml=ped86
    ? `<div class="ruleSection"><div class="ruleTitle">Comment lire cette enchère</div><div class="ruleGroups">${(ped86.sections||[]).map(sec=>`<div class="ruleGroup"><div class="ruleGroupHead">${esc(sec.title)}</div>${(sec.lines||[]).map(x=>`<div class="ruleText">${esc(x)}</div>`).join('')}</div>`).join('')}</div></div>`
    : ped85?`<div class="ruleSection"><div class="ruleTitle">Comment lire cette enchère</div><div class="ruleGroups"><div class="ruleGroup"><div class="ruleGroupHead">${esc(ped85.family)} · ${esc(ped85.variant)}</div>${(ped85.details||[]).map(x=>`<div class="ruleText">${esc(x)}</div>`).join('')}</div></div></div>`:'';
  const openingTag=(state.mode==='4'&&pre.length===1)?`<div style="margin-top:6px"><span class="originBadge">Ouverture · système Jess</span></div>`:'';
  const sourceExtras=!hasDirect?generics:[];
  const hasVisibleMeaning=!!((hasDirect&&summaries.length) || structural?.text || summaries.length || (!hasDirect&&generics.length));
  const factCloud=hasVisibleMeaning?`<div class="factCloud">${conventions.map(x=>`<span class="fact conv">${esc(x)}</span>`).join('')}${filteredFacts.map(f=>`<span class="fact">${esc(f.label)}</span>`).join('')}</div>`:'';
  const usefulGroups=hasVisibleMeaning&&groups?`<div class="ruleSection"><div class="ruleTitle">Précisions utiles</div><div class="ruleGroups">${groups}</div></div>`:'';
  const usefulGeneric=hasVisibleMeaning?genericHtml:'';
  const usefulCtx=hasVisibleMeaning?contextCollisionHtml(ms):'';
  const usefulInternal=hasVisibleMeaning?internalJessCollisionWarning(ms):'';
  const usefulCmp=hasVisibleMeaning?comparisonWarning(ms,exts):'';
  const usefulSupp=hasVisibleMeaning?suppressedContextHtml(hiddenProfiles):'';
  const usefulSources=hasVisibleMeaning?compactJessSourcesHtml(ms,sourceExtras):'';
  $('essentialCard').innerHTML=`<div class="meaningHead"><div><h2 class="meaningTitle">Signification de ${esc(bid)}</h2>${openingTag}<div style="margin-top:6px">${auditBadgeHtml(ms)}</div></div><div class="bigBadge ${tokClass(bid)} ${ownerToneClass(state.selected)}">${esc(bid)}</div></div>${directHtml}${factCloud}${pedagogyHtml}${usefulGroups}${usefulGeneric}${usefulCtx}${usefulInternal}${usefulCmp}${usefulSupp}${usefulSources}`;
}
function renderExpert(){
  const d=$('expertDetails'),s=$('expertSources'),a=$('expertAudit');
  if(!d||!s||!a)return;
  if(state.selected===null){d.innerHTML=s.innerHTML=a.innerHTML='<div class="empty">Sélectionne une enchère pour afficher cette vue.</div>';return}
  const pre=state.seq.slice(0,state.selected+1),idx=state.selected;
  const ms=jessMatchesForDisplayedBid(pre,idx),exts=externalVariantsForDisplayedBid(pre,idx);
  const direct=[]; const continuation=[];
  for(const g of ms){
    for(const def of (g.definitions||[])){
      const rec={g,def};
      if(def.role_v48==='continuation_rule')continuation.push(rec);
      else if(!def.exclude_from_primary_v5)direct.push(rec);
    }
  }
  const extDetails=exts.map(x=>`<div class="expertItem"><div class="expertMeaning">${esc(cleanExternalDisplayText(x.meaning||''))}</div><div class="expertMeta">${x.forcing?`<span class="fact">${esc(x.forcing)}</span>`:''}${x.alert?'<span class="fact conv">Alertable</span>':''}</div></div>`).join('');
  const jessDetails=direct.map(({g,def})=>`<div class="expertItem"><div class="expertMeaning">${esc(cleanExternalDisplayText(def.definition||''))}</div><div class="expertMeta"><span class="originBadge">Jess</span>${g.audit_v48?.status==='human_arbitration'?'<span class="auditBadge arbitration">à arbitrer</span>':''}</div></div>`).join('');
  const continuationHtml=continuation.length?`<details class="continuationDetails"><summary>${continuation.length} règle(s) de continuation détachée(s) du sens courant</summary>${continuation.map(({def})=>`<div class="expertItem muted"><div class="expertMeaning">${esc(cleanExternalDisplayText(def.definition||''))}</div></div>`).join('')}</details>`:'';
  d.innerHTML=(sourceIsExternalOnly()?extDetails:(jessDetails||extDetails))||'<div class="empty">Aucune définition directe.</div>';
  if(!sourceIsExternalOnly())d.innerHTML+=continuationHtml;

  const src=[]; const seen=new Set();
  for(const {def} of direct.concat(continuation)){
    const key=(def.source_path||'')+'|'+(def.paragraph_index??''); if(!def.source_path||seen.has(key))continue; seen.add(key);
    src.push(`<div class="sourceRow"><b>${esc(def.source_path)}</b><span>§ ${esc(def.paragraph_index??'—')}</span>${def.raw_text&&def.raw_text!==def.definition?`<div class="sourceExcerpt">${esc(def.raw_text)}</div>`:''}</div>`);
  }
  for(const x of exts){
    const key=(x.source_url||x.source||'')+'|'+(x.source_page||''); if(seen.has(key))continue;seen.add(key);
    src.push(`<div class="sourceRow"><b>${externalSourceHtml(x)}</b>${x.source_file?`<span>${esc(x.source_file)}</span>`:''}${x.context_excerpt?`<div class="sourceExcerpt">${esc(x.context_excerpt)}</div>`:''}</div>`);
  }
  s.innerHTML=src.join('')||'<div class="empty">Aucune provenance disponible.</div>';

  const audits=[];
  for(const g of ms){
    const av=g.audit_v48||{};
    audits.push(`<div class="auditRow"><div>${auditBadgeHtml([g])||'<span class="auditBadge validated">Audit V48</span>'}</div><div><b>${esc(g.sequence)}</b></div><div class="auditFacts">Définitions directes : ${esc(av.direct_definition_count??0)} · sources : ${esc(av.source_definition_count??0)}${(av.extended_warnings||[]).length?` · avertissements structurels : ${esc(av.extended_warnings.length)}`:''}</div>${(av.arbitration_reasons||[]).length?`<div class="warningInline">${av.arbitration_reasons.map(esc).join(' · ')}</div>`:''}</div>`);
  }
  if(exts.length){
    const collision=exts.some(x=>x?.audit_v48?.strict_chailley_collision);
    audits.push(`<div class="auditRow"><span class="auditBadge ${collision?'arbitration':'validated'}">${collision?'Collision source Chailley':'Source externe vérifiée'}</span><div class="auditFacts">${exts.length} variante(s) applicable(s) dans ce contexte.${collision?' Variantes incompatibles conservées explicitement.':''}</div></div>`);
  }
  a.innerHTML=audits.join('')||'<div class="empty">Aucune entrée active à auditer pour cette position.</div>';
}
function setupExpertTabs(){
  document.querySelectorAll('[data-expert-tab]').forEach(btn=>btn.addEventListener('click',()=>{
    document.querySelectorAll('[data-expert-tab]').forEach(x=>x.classList.toggle('active',x===btn));
    const wanted=btn.dataset.expertTab;
    for(const [name,id] of Object.entries({details:'expertDetails',sources:'expertSources',audit:'expertAudit'}))$(id)?.classList.toggle('hidden',name!==wanted);
  }));
}

function renderMeta(){
  if(state.selected===null){ $('metaCard').innerHTML='<div class="empty">Les informations de contexte apparaîtront ici.</div>'; return; }
  const pre=state.seq.slice(0,state.selected+1), ms=primaryMatches(pre), all=allMatches(pre), q=qualityOf(ms), review=reviewInfo(ms), arb=arbitrationInfo(ms), structural=structuralInfo(ms);
  const scenarioText=ms.length?[...new Set(ms.map(g=>g.scenario))].join(' · '):'—';
  const conf=[...new Set(ms.map(g=>g.doc_confidence?.level).filter(Boolean))].join(' · ')||'Non évalué';
  const alerts=[];
  if(isConflict(ms))alerts.push('Définitions multiples à comparer');
  if(contextCollisionInfo(ms))alerts.push('Plusieurs fiches Jess utilisent cette même chaîne : variantes conservées ensemble');
  if(ms.some(g=>g.semantic_flags?.context_ambiguous))alerts.push('Contexte ambigu dans au moins une source');
  if(all.length>ms.length)alerts.push('Règle(s) générale(s) disponible(s) séparément');
  if(structural && !ms.some(g=>activeDefs(g).length))alerts.push('Sens structurel uniquement : force/distribution non déduites');
  if(arb?.status?.startsWith('needs_'))alerts.push('Arbitrage humain encore nécessaire');
  const opp=oppositeModeInfo(pre); if(opp)alerts.push(`Même chaîne visible : sens différent en séquence à ${opp.mode} (${opp.summary})`);
  $('metaCard').innerHTML=`<h3>Contexte</h3><div class="metaGrid">
    <div class="miniStat"><div class="label">Mode</div><div class="value">${state.mode==='2'?'Séquence à 2':'Séquence à 4'}</div></div>
    <div class="miniStat"><div class="label">Routage</div><div class="value">Automatique · adversaires standard</div></div>
    <div class="miniStat"><div class="label">Revue documentaire</div><div class="value">${arb?esc(arb.label):(structural?'Sens structurel ajouté':review?`<span class="reviewStatus">${esc(reviewLabel(review.status))}</span>`:'Déjà suffisamment documentée')}</div></div>
    <div class="miniStat"><div class="label">Qualité source</div><div class="value">${esc(conf)}</div></div>
  </div>${alerts.length?`<div class="warningInline">${alerts.map(esc).join('<br>')}</div>`:''}`;
}
function renderPanels(){
  if(state.selected===null){$('detailsPanel').innerHTML='';$('evidencePanel').innerHTML='';$('sourcesPanel').innerHTML='';return}
  const pre=state.seq.slice(0,state.selected+1), ms=primaryMatches(pre), generics=genericApplicable(pre), all=[...ms,...generics];
  const defs=[];ms.forEach(g=>activeDefs(g).forEach(d=>defs.push({g,d}))); const gdefs=[];generics.forEach(g=>activeDefs(g).forEach(d=>gdefs.push({g,d})));
  const block=arr=>arr.map(({g,d})=>`<div class="variant"><div class="defText">${esc(d.definition||d.raw_text||'')}</div><div class="meta">${(d.conditions_v5||[]).map(c=>`<span class="tag context">${esc(c)}</span>`).join('')}${d.context_reconstructed_v5?'<span class="tag inferred">contexte reconstruit</span>':''}${g.generic_rule?'<span class="tag inferred">règle générique</span>':''}</div><div style="margin-top:8px;font-size:12px;color:var(--muted)">${esc(g.scenario)} · ${esc(g.sequence)}</div></div>`).join('');
  $('detailsPanel').innerHTML=(defs.length?`<div class="detailBlock">${block(defs)}</div>`:'<div class="empty">Pas de définition détaillée.</div>')+(gdefs.length?`<div class="ruleSection"><div class="ruleTitle">Règles générales applicables</div><div class="detailBlock">${block(gdefs)}</div></div>`:'');
  const evidence=[];all.forEach(g=>(g.evidence||[]).forEach(e=>evidence.push({...e,generic:g.generic_rule}))); const evseen=new Set(); const evuniq=evidence.filter(e=>{const k=[e.text,e.source_path,e.paragraph_index,e.relation].join('|');if(evseen.has(k))return false;evseen.add(k);return true});
  const classified=[];all.forEach(g=>(g.decoder_notes||[]).forEach(n=>classified.push({...n,generic:g.generic_rule}))); const cnseen=new Set(); const cnuniq=classified.filter(n=>{const k=[n.text,n.source_path,n.paragraph_index,n.relation].join('|');if(cnseen.has(k))return false;cnseen.add(k);return true});
  const tierLabel=t=>t==='essential'?'Essentiel':t==='review'?'À vérifier':'Complément';
  const classifiedHtml=cnuniq.length?`<div class="ruleSection"><div class="ruleTitle">Classement V11 des règles & nuances</div>${cnuniq.map(n=>`<div class="ev"><div class="evText">${esc(n.text)}</div><div class="meta">${originTag(n.origin)}<span class="tag ${n.display_tier==='review'?'context':''}">${tierLabel(n.display_tier)}</span>${(n.category_labels||[]).slice(0,3).map(x=>`<span class="tag">${esc(x)}</span>`).join('')}${n.generic?'<span class="tag inferred">règle générale</span>':''}</div><details><summary>Source</summary><div class="source">${esc(n.source_path||'')} — §${esc(n.paragraph_index??'')}</div></details></div>`).join('')}</div>`:'';
  const evidenceHtml=evuniq.length?evuniq.map(e=>`<div class="ev"><div class="evText">${esc(e.text)}</div><div class="meta">${originTag(e.origin)} ${e.relation_label?`<span class="tag">${esc(e.relation_label)}</span>`:''}${e.generic?'<span class="tag inferred">règle générale</span>':''}</div><details><summary>Source</summary><div class="source">${esc(e.source_path||'')} — §${esc(e.paragraph_index??'')}</div></details></div>`).join(''):'<div class="empty">Aucune information complémentaire rattachée.</div>';
  $('evidencePanel').innerHTML=classifiedHtml+evidenceHtml;
  const uniq=new Map();[...defs,...gdefs].forEach(({d})=>{const k=(d.source_path||'')+'#'+(d.paragraph_index??'');if(!uniq.has(k))uniq.set(k,{source_path:d.source_path,paragraph_index:d.paragraph_index,text:d.raw_text||d.definition||''})});cnuniq.forEach(n=>{const k=(n.source_path||'')+'#'+(n.paragraph_index??'');if(!uniq.has(k))uniq.set(k,{source_path:n.source_path,paragraph_index:n.paragraph_index,text:n.text})});
  const ctxSources=sourceContextInfo(ms);ctxSources.forEach(x=>{const k=(x.source_path||'')+'#'+(x.paragraph_index??'');if(!uniq.has(k))uniq.set(k,{source_path:x.source_path,paragraph_index:x.paragraph_index,text:x.text,contextOnly:true})});
  $('sourcesPanel').innerHTML=uniq.size?[...uniq.values()].map(d=>`<div class="ev"><div style="font-weight:700">${esc(d.source_path||'')}</div><div class="source">Paragraphe ${esc(d.paragraph_index??'')}${d.contextOnly?' · mention de contexte':''}</div><div class="evText" style="margin-top:6px">${esc(d.text||'')}</div></div>`).join(''):'<div class="empty">Aucune source disponible.</div>';
}
function resolveGenericNext(patternPrefix,actualPrefix,nextTok){
  const bind={};
  for(let i=0;i<patternPrefix.length;i++){
    const gm=patternPrefix[i].match(/^([1-7])(M|m|x)('?)$/), am=actualPrefix[i]?.match(/^([1-7])(♣|♦|♥|♠)$/);
    if(gm&&am)bind[gm[2]+gm[3]]=am[2];
  }
  const m=nextTok.match(/^([1-7])(M|m|x)('?)$/); if(!m)return [nextTok];
  const level=m[1],kind=m[2],prime=m[3],family=kind==='M'?['♥','♠']:kind==='m'?['♣','♦']:['♣','♦','♥','♠'];
  const exact=bind[kind+prime]; if(exact)return [level+exact];
  if(prime&&bind[kind])return family.filter(s=>s!==bind[kind]).map(s=>level+s);
  return family.map(s=>level+s);
}
function selectedPrefix(){
  if(state.selected===null) return state.seq.slice();
  return state.seq.slice(0,state.selected+1);
}
const V88_EXACT_INDEX=new Map();
for(const g of G){const k=String(g.sequence||'');if(!V88_EXACT_INDEX.has(k))V88_EXACT_INDEX.set(k,[]);V88_EXACT_INDEX.get(k).push(g)}
function exactConcreteGroups(fullSeq){
  if(state.mode==='4'){
    return G.filter(g=>
      allowed(g) && !g.generic_rule && v92GroupCompleteOnDisplayedPath(g,fullSeq) &&
      (activeDefs(g).length || (g.definition_summaries||[]).length || g.structural_v13)
    );
  }
  const seqText = fullSeq.join(' – ');
  return (V88_EXACT_INDEX.get(seqText)||[]).filter(g =>
    allowed(g) &&
    !g.generic_rule &&
    g.sequence === seqText &&
    (activeDefs(g).length || (g.definition_summaries||[]).length || g.structural_v13)
  );
}
function exactMeaningForContinuation(prefix,bid){
  const full=[...prefix,bid],nextIndex=prefix.length,actor=actorCampAt(nextIndex);
  if(prefix.length===0 && (state.mode==='2' || actor==='us')){
    const exactOpening=G.filter(g=>mode2Allowed(g)&&!g.generic_rule&&g.sequence===bid&&isOpeningGroup(g)).map(openingViewGroup).filter(Boolean);
    if(exactOpening.length)return {groups:exactOpening,text:refineSummaries(summaryOf(exactOpening))[0]||'',origin:'jess'};
    const genericOpening=G.filter(g=>mode2Allowed(g)&&g.generic_rule&&isOpeningGroup(g)&&match(toks(g.sequence),[bid])).map(openingViewGroup).filter(Boolean);
    if(genericOpening.length)return {groups:genericOpening,text:refineSummaries(summaryOf(genericOpening))[0]||'',origin:'jess'};
    if(state.mode==='4'){const path=jessPathContinuationInfo(prefix,bid);if(path)return path;}
    return {groups:[],text:'',origin:'none'};
  }
  if(sourceIsExternalOnly()){
    if(!externalReady()){ ensureExternalLoaded(); return {groups:[],text:'Chargement du complément…',origin:'none'}; }
    const exts=externalVariantsForDisplayedBid(full,nextIndex);
    if(exts.length)return {groups:[],text:exts[0].meaning,origin:'external',external:exts[0],externalCount:exts.length,actor};
    return {groups:[],text:'',origin:'none'};
  }
  if(state.mode==='4' && actor==='them'){
    if(externalReady()){
      const exts=externalVariantsForDisplayedBid(full,nextIndex);
      if(exts.length)return {groups:[],text:exts[0].meaning,origin:'external',external:exts[0],externalCount:exts.length,actor};
    }else ensureExternalLoaded();
    const jessPath=jessPathContinuationInfo(prefix,bid);
    if(jessPath)return jessPath;
    if(externalReady()){const pathInfo=externalPathContinuationInfo(prefix,bid);if(pathInfo)return pathInfo;}
    return {groups:[],text:'',origin:'none'};
  }
  let exact=exactConcreteGroups(full);
  if(state.mode==='4' && actor==='us' && !exact.length){
    const silent=silenceEquivalent(full);
    if(silent&&silent.length){
      const seqText=silent.join(' – ');
      exact=(V88_EXACT_INDEX.get(seqText)||[]).filter(g=>mode2Allowed(g)&&!g.generic_rule&&(activeDefs(g).length||(g.definition_summaries||[]).length||g.structural_v13));
    }
  }
  if(jessHasMeaning(exact) && !jessUnavailableOnly(exact)){
    const collision=contextCollisionInfo(exact);
    if(collision)return {groups:exact,text:'Plusieurs variantes Jess documentées pour cette chaîne',origin:'jess_context_collision',contextCollision:collision};
    const ss=refineSummaries(summaryOf(exact));
    const positive=ss.find(x=>!jessMeaningIsUnavailable(x));
    const direct=exact.flatMap(g=>activeDefs(g)).map(jessDefinitionMeaningText).find(Boolean)||'';
    const structural=exact.map(g=>String(g.structural_v13?.text||'').trim()).find(Boolean)||'';
    return {groups:exact,text:positive||ss[0]||direct||structural,origin:'jess',jessConflict:exact.some(g=>g.semantic_flags?.strong_conflict)};
  }
  let genericCandidates=allMatches(full).filter(g=>g.generic_rule&&jessGroupHasUsableMeaning(g));
  if(state.mode==='4'&&actor==='us'){
    const silent=silenceEquivalent(full);
    if(silent&&silent.length)genericCandidates=allMatchesMode2(silent).filter(g=>g.generic_rule&&jessGroupHasUsableMeaning(g));
  }
  if(genericCandidates.length){
    const summary=refineSummaries(summaryOf(genericCandidates))[0]||'';
    const direct=genericCandidates.flatMap(g=>activeDefs(g)).map(jessDefinitionMeaningText).find(Boolean)||'';
    return {groups:genericCandidates,text:summary||direct,origin:'jess'};
  }
  const jessPath=jessPathContinuationInfo(prefix,bid);
  if(jessPath)return jessPath;
  if(!externalReady()){ ensureExternalLoaded(); return {groups:[],text:'Chargement du complément…',origin:'none'}; }
  const exts=externalVariantsForDisplayedBid(full,nextIndex);
  if(exts.length)return {groups:exact,text:exts[0].meaning,origin:'external',external:exts[0],externalCount:exts.length,jessUnavailable:!!exact.length};
  const pathInfo=externalPathContinuationInfo(prefix,bid);
  if(pathInfo)return pathInfo;
  return {groups:[],text:'',origin:'none'};
}
function externalMeaningIsForbidden(text){
  const s=String(text||'').trim().toLowerCase();
  return /^(?:n[’']existe pas\b|impossible\b|interdit\b|indisponible\b|faute de bridge\b|sacril[eè]ge\b|vous dormez\b)/i.test(s)
    || /\bvous devez une ench[eè]re\b/i.test(s);
}
function isUsableExternalContinuationEntry(e){
  if(!e)return false;
  if(String(e.forcing||'').trim().toLowerCase()==='interdit')return false;
  return !externalMeaningIsForbidden(e.meaning);
}
function buildExternalNextIndex(db,predicate=null){
  const idx=new Map();
  for(const [seq,vals] of Object.entries(db||{})){
    const t=seq.split(' – '); if(!t.length)continue;
    for(const e of (Array.isArray(vals)?vals:[vals])){
      if(predicate && !predicate(e))continue;
      const scope=e.scope||'mode4_any';
      for(let i=0;i<t.length;i++){
        const p=t.slice(0,i).join(' – '),bid=t[i],key=scope+'|'+p;
        if(!idx.has(key))idx.set(key,new Set()); idx.get(key).add(bid);
      }
    }
  }
  return idx;
}
let CH_NEXT_INDEX=new Map();
let CH_STRICT_NEXT_INDEX=new Map();
let REF_NEXT_INDEX=new Map();
if(externalLoaded) refreshExternalIndexes();
function bidsFromIndex(idx,prefix,scopes){
  const p=prefix.join(' – '),out=new Set();
  for(const scope of scopes)for(const b of (idx.get(scope+'|'+p)||[]))out.add(b);
  return out;
}
function sourceScopes(prefix){
  let scopes=state.mode==='2'?['mode2']:[state.dealerCamp==='us'?'mode4_us':'mode4_them','mode4_any'];
  if(state.mode==='4' && prefix.length===0)scopes=[...scopes,'mode2'];
  return scopes;
}
function v88HintBidsFromObject(obj,prefix,scopes){
  const out=new Set(),p=(prefix||[]).join(' – ');
  for(const scope of (scopes||[]))for(const b of (obj?.[scope+'|'+p]||[]))out.add(b);
  return out;
}
function externalHintNextBids(prefix){
  const hints=window.JESS_EXT_HINTS||{},out=new Set(),scopes=sourceScopes(prefix);
  const chObj=sourceIsChailleyOnly()?hints.chStrict:hints.ch;
  const allowChailleyHere=chailleyAllowedForMixedPath(prefix);
  if(allowChailleyHere)for(const b of v88HintBidsFromObject(chObj,prefix,scopes))out.add(b);
  if(sourceAllowsReferences())for(const b of v88HintBidsFromObject(hints.refs,prefix,scopes))out.add(b);
  if(state.mode==='4' && state.dealerCamp==='us'){
    const silent=silenceEquivalent(prefix);
    if(silent){
      if(chailleyAllowedForMixedPath(silent))for(const b of v88HintBidsFromObject(chObj,silent,['mode2']))out.add(b);
      if(sourceAllowsReferences())for(const b of v88HintBidsFromObject(hints.refs,silent,['mode2']))out.add(b);
    }
  }
  // Les règles latentes Chailley sont dans jess-runtime.js et ne nécessitent pas le gros runtime externe.
  if(allowChailleyHere)for(const b of latentChailleyGeneralNextBids(prefix))out.add(b);
  return out;
}
function externalNextBids(prefix){
  if(!externalReady()){ ensureExternalLoaded(); return new Set(); }
  const key=v88CtxKey(prefix,'extNext');if(V88_CACHE.extNext.has(key))return V88_CACHE.extNext.get(key);
  const out=new Set(),scopes=sourceScopes(prefix);
  const chIndex=sourceIsChailleyOnly()?CH_STRICT_NEXT_INDEX:CH_NEXT_INDEX;
  const allowChailleyHere=chailleyAllowedForMixedPath(prefix);
  if(allowChailleyHere)for(const b of bidsFromIndex(chIndex,prefix,scopes))out.add(b);
  if(sourceAllowsReferences())for(const b of bidsFromIndex(REF_NEXT_INDEX,prefix,scopes))out.add(b);
  // Réutilisation des fiches silence-adverse lorsque nous ouvrons et les adversaires passent.
  if(state.mode==='4' && state.dealerCamp==='us'){
    const silent=silenceEquivalent(prefix);
    if(silent){
      if(chailleyAllowedForMixedPath(silent))for(const b of bidsFromIndex(chIndex,silent,['mode2']))out.add(b);
      if(sourceAllowsReferences())for(const b of bidsFromIndex(REF_NEXT_INDEX,silent,['mode2']))out.add(b);
    }
  }
  if(allowChailleyHere)for(const b of latentChailleyGeneralNextBids(prefix))out.add(b);
  V88_CACHE.extNext.set(key,out);return out;
}
function externalPathExists(seq,idx,scope){
  const p=seq.join(' – '); return (idx.get((scope||'mode4_any')+'|'+p)||new Set()).size>0;
}
function jessPathMatches(full){
  const key=v88CtxKey(full,'jessPath');if(V88_CACHE.jessPath.has(key))return V88_CACHE.jessPath.get(key);
  let result=false;
  if(state.mode==='4'){
    result=G.some(g=>allowed(g)&&!jessUnavailableOnly([g])&&jessGroupHasUsableMeaning(g)&&v92RouteProgress(g,full).length>0);
  }else{
    outer: for(const g of G){
      if(!allowed(g) || jessUnavailableOnly([g]) || !jessGroupHasUsableMeaning(g))continue;
      const t=toks(g.sequence);
      if(t.length<full.length)continue;
      const p=t.slice(0,full.length);
      if(p.every((x,i)=>x===full[i]) || match(p,full)){result=true;break outer}
    }
  }
  if(!result && state.mode==='4' && actorCampAt(full.length-1)==='us'){
    const silent=silenceEquivalent(full);
    if(silent){
      for(const g of G){
        if(!mode2Allowed(g) || jessUnavailableOnly([g]) || !jessGroupHasUsableMeaning(g))continue;
        const t=toks(g.sequence);
        if(t.length<silent.length)continue;
        const p=t.slice(0,silent.length);
        if(p.every((x,i)=>x===silent[i]) || match(p,silent)){result=true;break}
      }
    }
  }
  V88_CACHE.jessPath.set(key,result);return result;
}
function jessPathContinuationInfo(prefix,bid){
  const full=[...prefix,bid];
  if(!jessPathMatches(full))return null;
  if(state.mode==='4' && actorCampAt(full.length-1)==='them' && bid==='Passe')
    return {groups:[],text:'Passe adverse : le silence est compatible avec une branche Jess documentée.',origin:'jess_path'};
  return {groups:[],text:'Cette enchère est bien prévue dans une séquence Jess, mais le document ne lui donne pas ici une signification autonome suffisamment claire.',origin:'jess_path'};
}
function externalPathSourceLabels(prefix){
  if(!externalReady())return [];
  const labels=[],scopes=sourceScopes(prefix);
  const chIndex=sourceIsChailleyOnly()?CH_STRICT_NEXT_INDEX:CH_NEXT_INDEX;
  let hasCh=false,hasRef=false;
  const allowChailleyHere=chailleyAllowedForMixedPath(prefix);
  if(allowChailleyHere){
    hasCh=bidsFromIndex(chIndex,prefix,scopes).size>0 || latentChailleyGeneralNextBids(prefix).size>0;
    if(!hasCh && state.mode==='4' && state.dealerCamp==='us'){
      const silent=silenceEquivalent(prefix);
      if(silent && chailleyAllowedForMixedPath(silent))hasCh=bidsFromIndex(chIndex,silent,['mode2']).size>0;
    }
  }
  if(sourceAllowsReferences()){
    hasRef=bidsFromIndex(REF_NEXT_INDEX,prefix,scopes).size>0;
    if(!hasRef && state.mode==='4' && state.dealerCamp==='us'){
      const silent=silenceEquivalent(prefix);
      if(silent)hasRef=bidsFromIndex(REF_NEXT_INDEX,silent,['mode2']).size>0;
    }
  }
  if(hasCh)labels.push('Chailley');
  if(hasRef)labels.push('Références');
  return labels;
}
function externalPathContinuationInfo(prefix,bid){
  const full=[...prefix,bid];
  const exact=externalVariantsForDisplayedBid(full,full.length-1); if(exact.length)return null;
  const labels=externalPathSourceLabels(full);
  if(labels.length || prefix.length===0){
    const label=labels.length?labels.join(' + '):'complément externe';
    return {groups:[],text:`Enchère présente dans une branche ${label} ; son sens exact n’est pas isolé à ce palier.`,origin:'external_path',external:{source:label},externalCount:1};
  }
  return null;
}
function jessContinuationBidSet(prefix){
  const key=v88CtxKey(prefix,'jessNext');if(V88_CACHE.jessNext.has(key))return V88_CACHE.jessNext.get(key);
  const bids=new Set(),nextIndex=prefix.length,actor=actorCampAt(nextIndex);
  if(state.mode==='2'){
    if(prefix.length===0){
      for(const g of G){
        if(!mode2Allowed(g) || !isOpeningGroup(g) || jessUnavailableOnly([g]))continue;
        const t=toks(g.sequence);if(t.length!==1)continue;
        if(g.generic_rule)for(const bid of resolveGenericNext([],[],t[0]))bids.add(bid); else bids.add(t[0]);
      }
      V88_CACHE.jessNext.set(key,bids);return bids;
    }
    for(const g of G){
      if(!allowed(g) || jessUnavailableOnly([g]) || !jessGroupHasUsableMeaning(g))continue;
      const t=toks(g.sequence);if(t.length<=prefix.length)continue;
      const patternPrefix=t.slice(0,prefix.length);
      if(patternPrefix.every((x,i)=>x===prefix[i]) || match(patternPrefix,prefix)){
        const next=t[prefix.length];
        if(genTok(next))for(const bid of resolveGenericNext(patternPrefix,prefix,next))bids.add(bid); else bids.add(next);
      }
    }
    V88_CACHE.jessNext.set(key,bids);return bids;
  }

  // V92 : en mode 4, on lit les routes canoniques calculées à partir de la
  // provenance des groupes. Ainsi un Drury de main passée exige bien les Passe
  // adverses intermédiaires, tandis qu'une vraie intervention reste à son siège.
  for(const g of G){
    if(!allowed(g) || jessUnavailableOnly([g]) || !jessGroupHasUsableMeaning(g))continue;
    for(const route of v92RouteProgress(g,prefix)){
      if(route.length<=prefix.length)continue;
      const next=route[prefix.length],patternPrefix=route.slice(0,prefix.length);
      if(genTok(next))for(const bid of resolveGenericNext(patternPrefix,prefix,next))bids.add(bid);
      else bids.add(next);
    }
  }

  // En plus des routes mode4, conserver les séquences à deux lorsque les
  // adversaires ont réellement passé à chaque tour.
  if(actor==='us'){
    const silentPrefix=silenceEquivalent(prefix);
    if(silentPrefix){
      for(const g of G){
        if(!mode2Allowed(g) || jessUnavailableOnly([g]) || !jessGroupHasUsableMeaning(g))continue;
        const t=toks(g.sequence);if(t.length<=silentPrefix.length)continue;
        const patternPrefix=t.slice(0,silentPrefix.length);
        if(patternPrefix.every((x,i)=>x===silentPrefix[i]) || match(patternPrefix,silentPrefix)){
          const next=t[silentPrefix.length];
          if(genTok(next))for(const bid of resolveGenericNext(patternPrefix,silentPrefix,next))bids.add(bid); else bids.add(next);
        }
      }
    }
  }
  V88_CACHE.jessNext.set(key,bids);return bids;
}
function legalContractContinuation(prefix,bid){
  if(!isContractBid(bid))return true;
  let highest=-1;
  for(const x of (prefix||[]))if(isContractBid(x))highest=Math.max(highest,bidSortKey(x));
  return bidSortKey(bid)>highest;
}

function continuationBidSet(prefix){
  // Jess reste prioritaire. V77 ajoute un garde-fou de légalité afin qu'une
  // reconstruction source ne puisse jamais proposer un contrat déjà dépassé.
  const jess=new Set([...jessContinuationBidSet(prefix)].filter(b=>legalContractContinuation(prefix,b)));
  if(jess.size)return jess;
  const bids=new Set();
  for(const bid of externalNextBids(prefix))if(legalContractContinuation(prefix,bid))bids.add(bid);
  return bids;
}
function bidSortKey(bid){
  if(bid==='Passe')return 800;
  if(bid==='X')return 810;
  if(bid==='XX')return 820;
  const m=bid.match(/^([1-7])(♣|♦|♥|♠|SA)$/);
  if(!m)return 999;
  const order={'♣':0,'♦':1,'♥':2,'♠':3,'SA':4};
  return (+m[1])*10+order[m[2]];
}
function isContractBid(bid){
  return /^([1-7])(♣|♦|♥|♠|SA)$/.test(String(bid||''));
}
function lastContractBid(prefix){
  for(let i=(prefix||[]).length-1;i>=0;i--){
    if(isContractBid(prefix[i]))return prefix[i];
  }
  return null;
}
function auctionIsClosed(prefix){
  const p=prefix||[];
  // Quatre Passe au départ ferment une donne passée générale.
  if(p.length>=4 && p.slice(-4).every(x=>x==='Passe'))return true;
  // Après n'importe quelle action non-Passe, trois Passe consécutifs ferment l'enchère.
  if(p.length>=3 && p.slice(-3).every(x=>x==='Passe') && p.slice(0,-3).some(x=>x!=='Passe'))return true;
  return false;
}
function shouldRestartOnBid(prefix,bid){
  // V84 : une enchère réellement terminée peut être suivie immédiatement du
  // début de la donne suivante sans vider manuellement l'écran. Passe ou une
  // enchère contractuelle peuvent ouvrir cette nouvelle séquence ; X/XX non.
  if(auctionIsClosed(prefix))return bid==='Passe' || isContractBid(bid);
  // V72 conservé : hors enchère fermée, une enchère contractuelle moins chère
  // que la dernière enchère contractuelle signale aussi un nouveau départ.
  // Passe / X / XX ne sont pas des niveaux d'enchère : 1♣ – Passe – 1♠ reste intact.
  if(!isContractBid(bid))return false;
  const prev=lastContractBid(prefix);
  return !!prev && bidSortKey(bid)<bidSortKey(prev);
}
function terminalStatus(prefix){
  if(!prefix.length)return null;
  const exact=exactConcreteGroups(prefix);
  const terminalRe=/(?:enchère d[’']arrêt|pour jouer|\bPLJ\b|barrage\s*\/\s*conclusion|\bconclusion\b)/i;
  for(const g of exact){
    const texts=[];
    for(const d of activeDefs(g))texts.push(d.definition||'');
    for(const n of (g.decoder_notes||[]))if(n.relation==='selected_bid')texts.push(n.text||'');
    const hit=texts.find(x=>terminalRe.test(String(x)));
    if(hit)return {source:'Jess',text:'Enchère terminale : la séquence est destinée à s’arrêter ici.'};
  }
  // Si Jess connaît l’enchère mais ne matérialise aucun enfant, l’externe peut
  // seulement confirmer le caractère terminal. On ne fabrique plus une fausse
  // carte « Passe Chailley » parmi les continuations.
  if(exact.length && externalReady()){
    const exts=externalVariantsForDisplayedBid(prefix,prefix.length-1);
    const hit=exts.find(x=>terminalRe.test(String(x.meaning||'')) && String(x.forcing||'').toUpperCase()!=='F');
    if(hit)return {source:'confirmation externe',text:'Enchère d’arrêt : Passe est attendu.'};
  }
  return null;
}
function nextMap(){
  const prefix=selectedPrefix();
  const map=new Map();
  for(const bid of continuationBidSet(prefix)){
    const info=exactMeaningForContinuation(prefix,bid);
    map.set(bid,info);
  }
  return map;
}
function siblingMap(prefix){
  const map=new Map();
  if(prefix.length<2)return map;
  const parent=prefix.slice(0,-1),current=prefix.at(-1);
  for(const bid of continuationBidSet(parent)){
    if(bid===current)continue;
    const info=exactMeaningForContinuation(parent,bid);
    if(info.origin!=='none')map.set(bid,info);
  }
  return map;
}
function renderSiblingAlternatives(prefix,show){
  const wrap=$('siblingWrap'),grid=$('siblingGrid'),sub=$('siblingSub');
  if(!wrap||!grid||!sub)return;
  if(!show||prefix.length<2){wrap.classList.add('hidden');grid.innerHTML='';return;}
  const parent=prefix.slice(0,-1),arr=[...siblingMap(prefix).entries()].sort((a,b)=>bidSortKey(a[0])-bidSortKey(b[0]));
  if(!arr.length){wrap.classList.add('hidden');grid.innerHTML='';return;}
  wrap.classList.remove('hidden');
  sub.textContent=`Autres enchères documentées après ${parent.join(' – ')}.`;
  grid.innerHTML=arr.map(([bid,info])=>{
    const badge=(info.origin==='external'||info.origin==='external_path')?`<span class="extBadge">${esc(externalSourceLabel(info.external))}</span>`:'';
    const count=info.origin==='external'&&info.externalCount>1?`<span class="extCount">${info.externalCount} variantes</span>`:'';
    return `<button class="nextCard ${tokClass(bid)}" data-alt="${esc(bid)}" type="button"><div class="nextTop"><div class="nextBid">${esc(bid)}</div>${badge}</div><div class="nextMean">${esc(info.text||'')}</div>${count}<div class="nextFoot">Remplacer l’enchère sélectionnée</div></button>`;
  }).join('');
  document.querySelectorAll('[data-alt]').forEach(b=>b.addEventListener('click',()=>{
    const currentPrefix=selectedPrefix(),parentNow=currentPrefix.slice(0,-1);
    // V84 : remplacer le carton courant est une édition à part entière ;
    // Annuler doit restaurer exactement le carton remplacé.
    pushUndoSnapshot();
    state.seq=[...parentNow,b.dataset.alt];state.selected=state.seq.length-1;renderThenHydrate();
  }));
}
function renderNext(){
  const prefix=selectedPrefix(),arr=[...nextMap().entries()].filter(([,info])=>info.origin!=='none').sort((a,b)=>bidSortKey(a[0])-bidSortKey(b[0]));
  const title=$('nextTitle');if(title)title.textContent='Continuations possibles';
  const sub=$('nextSub'),term=terminalStatus(prefix);
  if(sub){
    if(term){sub.textContent=`${term.text} Une intervention adverse reste évidemment possible.`;sub.style.display='block';}
    else{sub.textContent='';sub.style.display='none';}
  }
  $('nextGrid').innerHTML=arr.length?arr.map(([bid,info])=>{
    const badge=(info.origin==='external'||info.origin==='external_path')?`<span class="extBadge">${esc(externalSourceLabel(info.external))}</span>`:'';
    const count=info.origin==='external'&&info.externalCount>1?`<span class="extCount">${info.externalCount} variantes</span>`:'';
    return `<button class="nextCard ${tokClass(bid)}" data-next="${esc(bid)}" type="button"><div class="nextTop"><div class="nextBid">${esc(bid)}</div>${badge}</div><div class="nextMean">${esc(info.text||'')}</div>${count}<div class="nextFoot">Cliquer pour continuer</div></button>`;
  }).join(''):'<div class="empty">Aucune continuation supplémentaire réellement documentée ici.</div>';
  document.querySelectorAll('[data-next]').forEach(b=>b.addEventListener('click',()=>{pushUndoSnapshot(); const prefixNow=selectedPrefix();state.seq=[...prefixNow,b.dataset.next];state.selected=state.seq.length-1;renderThenHydrate()}));
}

function refreshKeyboard(){
  const prefix=selectedPrefix();
  const jessNext=new Set([...jessContinuationBidSet(prefix)].filter(b=>legalContractContinuation(prefix,b)));
  // V88 : Chailley/références restent visibles en couche secondaire même si Jess
  // connaît déjà d'autres continuations. C'est la distinction UX voulue :
  // Jess = clair ; externe seul = semi-éclairé ; inconnu = sombre.
  const externalBase=externalReady()?externalNextBids(prefix):externalHintNextBids(prefix);
  const externalNext=new Set([...externalBase].filter(b=>legalContractContinuation(prefix,b)));
  const active=prefix.length>0 || jessNext.size>0 || externalNext.size>0;
  document.querySelectorAll('#callGrid [data-bid], .specials [data-bid]').forEach(b=>{
    const bid=b.dataset.bid;
    const jessKnown=jessNext.has(bid);
    const externalKnown=externalNext.has(bid);
    const strictExternal=sourceIsExternalOnly();
    const known=active && (strictExternal?externalKnown:jessKnown);
    const externalOnly=active && !jessKnown && externalKnown;
    const pureUnknown=active && !jessKnown && !externalKnown;
    b.classList.toggle('knownNext',known);
    b.classList.toggle('externalNext',externalOnly || (strictExternal&&externalKnown));
    b.classList.toggle('dimmedNext',pureUnknown);
    b.classList.toggle('hardDimmed',pureUnknown);
    // Mode Chailley/Références exclusif : seule la source active reste cliquable.
    b.disabled=strictExternal && !externalKnown;
    b.classList.toggle('sourceDisabled',strictExternal&&!externalKnown);
  });
}
function renderStrip(){
  const wrap=$('currentStrip');
  if(!wrap) return;
  wrap.innerHTML='';
  wrap.style.display='none';
}

function renderHistory(){
  const wrap=$('historyStack');
  if(!wrap) return;
  if(state.selected===null || !state.seq.length){
    wrap.innerHTML='<div class="empty">Aucune enchère jouée pour l’instant.</div>';
    return;
  }
  const items=[];
  for(let i=state.selected-1;i>=0;i--){
    const pre=state.seq.slice(0,i+1);
    const bid=state.seq[i];
    const txt=effectiveSummary(pre)||'Aucune définition indexée';
    items.push({i,bid,txt,seq:pre.join(' – ')});
  }
  if(!items.length){
    wrap.innerHTML='<div class="empty">Cette enchère est la première de la séquence.</div>';
    return;
  }
  wrap.innerHTML=items.map(x=>`<button class="historyCard ${ownerToneClass(x.i)}" data-history-step="${x.i}" type="button"><div class="historyBadge ${tokClass(x.bid)} ${ownerToneClass(x.i)}">${esc(x.bid)}</div><div class="historyMeta"><div class="historyMeaning">${esc(x.txt)}</div></div></button>`).join('');
  document.querySelectorAll('[data-history-step]').forEach(b=>b.addEventListener('click',()=>{state.selected=+b.dataset.historyStep;renderAll()}));
}

function renderRead(){
  if(!state.seq.length){$('readGrid').innerHTML='<div class="empty">La lecture complète apparaîtra ici.</div>';return}
  $('readGrid').innerHTML=state.seq.map((bid,i)=>{const pre=state.seq.slice(0,i+1),ms=primaryMatches(pre),txt=summaryOf(ms),gen=genericApplicable(pre),struct=structuralInfo(ms);return `<button class="readCard" data-step="${i}" type="button"><div class="readTop"><div><div class="readBid ${tokClass(bid)}">${esc(bid)}${gen.length?'<span class="genericBadge">+ règle générale</span>':''}${struct?'<span class="genericBadge">structurel</span>':''}</div><div class="readSeq">${esc(pre.join(' – '))}</div></div>${isConflict(ms)?'<span class="badge warn">à comparer</span>':''}</div><div class="readMeaning">${txt.length?esc(txt.slice(0,3).join(' · ')):'Aucune définition indexée.'}</div></button>`}).join('');
  document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{state.selected=+b.dataset.step;renderAll()}));
}
function safeRender(fn,name){
  try{fn()}catch(e){console.error('Erreur '+name,e)}
}
function renderMain(){
  safeRender(renderAuction,'auction');
  safeRender(renderStrip,'sequence');
  safeRender(renderEssential,'meaning');
  $('undo').disabled=!state.seq.length && !hasUndoSnapshotForCurrentContext();
  // V55 : la colorisation globale n'est faite qu'une seule fois, en fin de renderAll().
}
function renderAll(){
  // V55 : conserver la position de lecture; les enchères existantes ne sont plus recréées.
  // Les panneaux sont reconstruits, mais le clic ne doit plus faire sauter la page.
  const sx=window.scrollX||0, sy=window.scrollY||0;
  safeRender(renderNotice,'notice');
  renderMain();
  safeRender(renderNext,'continuations');
  safeRender(renderHistory,'history');
  safeRender(refreshKeyboard,'keyboard');
  colorizeSuitSymbols(document);
  requestAnimationFrame(()=>{
    if(Math.abs((window.scrollX||0)-sx)>1 || Math.abs((window.scrollY||0)-sy)>1) window.scrollTo(sx,sy);
  });
}
function setMode(mode){
  mode=String(mode)==='4'?'4':'2';
  state.mode=mode;
  state.seq=[];
  state.selected=null;
  const m2=$('mode2'),m4=$('mode4'),m2t=$('mode2Top'),m4t=$('mode4Top'),row=$('dealerCampRow');
  state.scenario='*';
  if(m2)m2.classList.toggle('active',mode==='2');
  if(m4)m4.classList.toggle('active',mode==='4');
  if(m2t)m2t.classList.toggle('active',mode==='2');
  if(m4t)m4t.classList.toggle('active',mode==='4');
  if(row)row.style.display=mode==='4'?'block':'none';
  syncContextControls();
  renderAll();
}
function setupCalls(){
  const suits=[['♣','c'],['♦','d'],['♥','h'],['♠','s'],['SA','nt']];
  let html='';
  for(let l=1;l<=7;l++) for(const [s,c] of suits) html += `<button class="call ${c}" data-bid="${l+s}" type="button">${l}${s}</button>`;
  $('callGrid').innerHTML=html;
  document.querySelectorAll('[data-bid]').forEach(b=>b.addEventListener('click',()=>{if(b.disabled)return; const prefix=selectedPrefix(); const bid=b.dataset.bid; pushUndoSnapshot(); if(shouldRestartOnBid(prefix,bid)){ state.seq=[bid]; state.selected=0; } else { state.seq=[...prefix,bid]; state.selected=state.seq.length-1; } renderThenHydrate()}));
}
function search(){
  const q=$('search')?.value.trim().toLocaleLowerCase('fr')||'';
  if(q.length<2){ if($('searchResults'))$('searchResults').innerHTML=''; return; }
  const out=[];
  if(sourceAllowsJess()){
    for(const g of G){
      if(g.hidden_v12||String(g.mode)!==state.mode)continue;
      const hay=[g.sequence,g.scenario,g.short_summary||'',...(g.conventions||[]),...(g.definition_summaries||[]),...(g.facts||[]).map(f=>f.label),...(g.decoder_notes||[]).map(n=>n.text)].join(' ').toLocaleLowerCase('fr');
      if(hay.includes(q)){out.push({mode:String(g.mode),sequence:g.sequence,source:'Jess',summary:refineSummaries(g.definition_summaries||[])[0]||g.short_summary||'',scenario:g.scenario,profiles:g.requires_opponent_profile||[]});if(out.length>=30)break}
    }
  }
  function searchExternal(db,sourceGate){
    if(!sourceGate)return;
    for(const [sequence,vals] of Object.entries(db||{})){
      const arr=Array.isArray(vals)?vals:[vals];
      for(const v of arr){
        if(db===EXT19 && sourceIsChailleyOnly() && !isDirectChailleyFiche(v))continue;
        const mode=v.scope==='mode2'?'2':'4'; if(mode!==state.mode)continue;
        const hay=[sequence,v.meaning||'',v.source||'',v.context_excerpt||''].join(' ').toLocaleLowerCase('fr');
        if(hay.includes(q)){out.push({mode,sequence,source:externalSourceLabel(v),summary:cleanExternalDisplayText(v.meaning||'')});break}
      }
      if(out.length>=60)break;
    }
  }
  searchExternal(EXT19,sourceAllowsChailley());
  searchExternal(REF47,sourceAllowsReferences());
  const seen=new Set(),uniq=out.filter(x=>{const k=x.mode+'|'+x.sequence+'|'+x.source;if(seen.has(k))return false;seen.add(k);return true}).slice(0,60);
  $('searchResults').innerHTML=uniq.length?uniq.map((x,i)=>`<button class="result" data-search-idx="${i}" type="button"><b>${esc(x.sequence)}</b><div>${esc(x.summary)}</div><div class="source">${esc(x.source)}${x.scenario?` · ${esc(x.scenario)}`:''}</div></button>`).join(''):'<div class="empty">Aucun résultat dans les sources actives.</div>';
  document.querySelectorAll('[data-search-idx]').forEach(b=>b.addEventListener('click',()=>{
    const x=uniq[+b.dataset.searchIdx]; if(!x)return; state.mode=x.mode; state.seq=toks(x.sequence); state.selected=state.seq.length-1;
    if(state.mode==='4'&&x.scenario){state.scenario=x.scenario;const c=scenarioCamp(x.scenario);if(c==='us'||c==='them')state.dealerCamp=c;if(x.profiles?.length)state.opponentProfile=x.profiles[0];}
    syncTopMode(); syncDealerControls(); syncContextControls(); const row=$('dealerCampRow');if(row)row.style.display=state.mode==='4'?'block':'none'; renderAll();
  }));
  colorizeSuitSymbols($('searchResults'));
}

function sequenceAllowedByExternalPath(seq){
  if(!sourceIsExternalOnly())return true;
  let prefix=[];
  for(const bid of seq){const allowed=externalNextBids(prefix);if(!allowed.has(bid))return false;prefix=[...prefix,bid]}
  return true;
}

function syncSourceMode(){
  const ids={mixed:'sourceMixed',jess:'sourceJess',chailley:'sourceChailley',refs:'sourceRefs'};
  for(const [mode,id] of Object.entries(ids)){const el=$(id);if(el)el.classList.toggle('active',state.sourceMode===mode)}
  const hint=$('sourceModeHint'); if(!hint)return;
  hint.textContent=state.sourceMode==='chailley'?'Chailley uniquement : aucun fallback Jess, FFB ou ClaireBridge.'
    :state.sourceMode==='jess'?'Jess uniquement : aucune définition externe utilisée.'
    :state.sourceMode==='refs'?'Références uniquement : FFB/SEF 2024 et ClaireBridge.'
    :'Jess prioritaire, puis Chailley, puis FFB/ClaireBridge en fallback.';
}
function setSourceMode(mode){
  state.sourceMode=['mixed','jess','chailley','refs'].includes(mode)?mode:'mixed';
  syncSourceMode(); renderAll(); if($('searchResults'))$('searchResults').innerHTML='';
  // Les modes externes sont un choix explicite de l'utilisateur : charger alors
  // le runtime complet garantit qu'un bouton filtré dispose aussi de sa fiche.
  if(sourceIsExternalOnly()&&!externalReady())ensureExternalLoaded().then(()=>renderAll());
}
function syncContextControls(){
  // V54 : interface sans choix de contexte ni profil adverse.
  state.scenario='*';
  state.opponentProfile='standard';
}

function syncDealerControls(){
  const us=$('dealerUs'),them=$('dealerThem');
  if(us)us.classList.toggle('active',state.dealerCamp==='us');
  if(them)them.classList.toggle('active',state.dealerCamp==='them');
}
function setDealerCamp(camp){
  state.dealerCamp=camp==='them'?'them':'us';
  if(state.scenario!=='*'&&!isMixedKScenario(state.scenario)&&scenarioCamp(state.scenario)!==state.dealerCamp)state.scenario='*';
  syncDealerControls(); syncContextControls();
  renderAll();
  syncTopMode();
}
function invertDealerCamp(){ setDealerCamp(oppositeCamp(state.dealerCamp)); }

function syncTopMode(){
  const m2=$('mode2Top'),m4=$('mode4Top');
  if(m2)m2.classList.toggle('active',state.mode==='2');
  if(m4)m4.classList.toggle('active',state.mode==='4');
}

$('mode2').addEventListener('click',()=>setMode('2'));
$('mode4').addEventListener('click',()=>setMode('4'));
$('mode2Top')?.addEventListener('click',e=>{e.preventDefault();setMode('2')});
$('mode4Top')?.addEventListener('click',e=>{e.preventDefault();setMode('4')});
$('dealerUs').addEventListener('click',()=>setDealerCamp('us'));
$('dealerThem').addEventListener('click',()=>setDealerCamp('them'));
$('invertDealer')?.addEventListener('click',invertDealerCamp);
$('sourceMixed')?.addEventListener('click',()=>setSourceMode('mixed'));
$('sourceJess')?.addEventListener('click',()=>setSourceMode('jess'));
$('sourceChailley')?.addEventListener('click',()=>setSourceMode('chailley'));
$('sourceRefs')?.addEventListener('click',()=>setSourceMode('refs'));
$('applyManual').addEventListener('click',()=>{
  const parsed=parseDetailed($('manual').value);
  if(parsed.invalid.length){
    setManualError(`Élément${parsed.invalid.length>1?'s':''} non reconnu${parsed.invalid.length>1?'s':''} : ${parsed.invalid.join(', ')}.`);
    return;
  }
  const proposed=parsed.tokens;
  const legalityError=manualAuctionError(proposed,state.mode);
  if(legalityError){setManualError(legalityError);return;}
  if(sourceIsExternalOnly()&&!sequenceAllowedByExternalPath(proposed)){
    setManualError('Cette séquence sort des branches documentées par la source exclusive active.');
    return;
  }
  setManualError(''); pushUndoSnapshot(); state.seq=proposed; state.selected=state.seq.length?state.seq.length-1:null; renderThenHydrate();
});
$('manual').addEventListener('input',()=>setManualError(''));
$('manual').addEventListener('keydown',e=>{if(e.key==='Enter')$('applyManual').click()});
$('undo').addEventListener('click',()=>{if(restoreUndoSnapshot()){ renderThenHydrate(); return; } state.seq.pop(); state.selected=state.seq.length?Math.min(state.selected??0,state.seq.length-1):null; renderAll()});
$('clear').addEventListener('click',()=>{if(state.seq.length)pushUndoSnapshot(); state.seq=[]; state.selected=null; $('manual').value=''; setManualError(''); renderAll()});

setupCalls();
syncTopMode();
syncDealerControls();
syncContextControls();
state.sourceMode='mixed'; // V93 : mode mixte par défaut ; filtres source visibles et optionnels.
syncSourceMode();
renderAll();
