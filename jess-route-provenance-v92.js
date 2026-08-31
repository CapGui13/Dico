/* Dictionnaire Jess — V92 P1 hardening
   Provenance de chemin pour Séq à 4 + barrières sémantiques Jess → Chailley.
   Cette couche ne change aucune définition métier. Elle ajoute seulement une
   représentation d'affichage à quatre sièges aux chemins Jess historiques. */
(function(){
  const G=window.JESS_DB?.dictionary||[];

  // Barrières validées après audit V91 des overlaps exacts Jess / Chailley.
  // Une fois un de ces préfixes interprété selon Jess, une branche Chailley
  // incompatible ne doit plus être greffée en aval en mode mixte.
  // 1SA–4SA est volontairement exclu : le flag F/NF divergeait, mais les deux
  // sources décrivent le même quantitatif 16–17 ; ce n'était pas une collision.
  const semanticBarriers=[
    ['1♣','2♠'],['1♣','2♣'],['1♣','2♥'],['1♣','2♦'],['1♣','3♣'],
    ['1♥','1SA'],['1♥','3♣'],['1♥','3♥'],
    ['1♦','2♦'],['1♦','3♣'],['1♦','3♦'],
    ['2♠','4♥'],['2♥','2SA'],['2♥','2♠'],['2♥','3♦'],['2♦','2SA'],['2♦','3♣'],
    ['1♠','2♦','2SA'],['1♣','1♥','3♦'],['1♣','1♦','1♥'],['1♥','2♣','2SA'],
    ['1♦','2SA','3♣'],['1♦','2SA','4♥'],['1♦','2♥','3♣'],['2♦','2♥','3♣'],
    ['2♦','3♦','4♣'],['1SA','2♥','2♠','2SA'],['1SA','2♦','2♥','2SA'],
    ['1SA','2♦','2♥','2♠'],['1♣','1♦','1SA','3♦'],['2♦','2♥','2♠','3♥'],
    ['1♣','1♠','2♠','2SA','3♠'],['1♣','1♠','2♥','2♠','3♠'],
    ['1♣','1♦','1♥','1♠','1SA']
  ];

  const competitionRe=/(?:interv(?:ention|ient|enu)?|advers|punitif|d.?appel|\beeg\b|opposition|contre|surcontre|r[eé]veil|comp[eé]titi|surench|fit adverse|collante)/i;
  const opposite=c=>c==='us'?'them':'us';
  const scenarioCamp=s=>/^[ABCD]\s*—/.test(s||'')?'us':/^[EFGHIJ]\s*—/.test(s||'')?'them':'mixed';
  const activeDefs=g=>(g?.definitions||[]).filter(d=>!d.exclude_from_primary_v5);
  const meaningful=g=>activeDefs(g).length || (g?.definition_summaries||[]).some(x=>String(x||'').trim()) || String(g?.structural_v13?.text||'').trim();
  // Classification uniquement sur le sens direct du carton. Les notes de
  // contexte peuvent parler de compétitives même pour une racine purement
  // partenariat (ex. Drury), ce qui ne doit pas reclasser toute la branche.
  const blob=g=>[
    g?.short_summary||'',...(g?.definition_summaries||[]),
    ...activeDefs(g).map(d=>d?.definition||d?.raw_text||''),...(g?.conventions||[])
  ].join(' ');

  function scenarioARouteKind(g){
    const t=String(g?.sequence||'').split(' – ').filter(Boolean);
    if(t.some(x=>x==='X'||x==='XX'))return 'table';
    // Preuve structurelle : un Passe adverse est écrit à sa place, puis le même
    // siège agit plus tard. Ce n'est donc plus une simple séquence de partenariat.
    let seenOpponentPass=false;
    for(let i=1;i<t.length;i+=2){
      if(t[i]==='Passe')seenOpponentPass=true;
      else if(seenOpponentPass)return 'table';
    }
    if(competitionRe.test(blob(g)))return 'table';
    return 'partnership';
  }

  function expandDisplayRoutes(g){
    const source=String(g?.sequence||'').split(' – ').filter(Boolean);
    if(!source.length)return [];
    const start=scenarioCamp(g.scenario);
    if(start==='mixed')return [source];
    const kind=g.route_kind_v92||'table';
    const endpointMustBeUs=!!meaningful(g);

    // Une source mode4 peut omettre un Passe adverse entre deux actions de notre
    // camp. On reconstruit toutes les expansions de coût minimal. Le premier
    // carton reste obligatoirement au camp annoncé par le scénario.
    let states=[{actor:start,expanded:[],sourceOwners:[],cost:0}];
    for(let i=0;i<source.length;i++){
      const tok=source[i],next=[];
      for(const st of states){
        // Consommer le carton à l'acteur courant.
        if(!(kind==='partnership' && st.actor!=='us')){
          next.push({actor:opposite(st.actor),expanded:[...st.expanded,tok],sourceOwners:[...st.sourceOwners,st.actor],cost:st.cost});
        }
        // Seuls les Passe adverses peuvent être implicites. Après ce Passe, le
        // carton source appartient nécessairement à notre camp.
        if(i>0 && st.actor==='them'){
          next.push({actor:'them',expanded:[...st.expanded,'Passe',tok],sourceOwners:[...st.sourceOwners,'us'],cost:st.cost+1});
        }
      }
      if(!next.length)return [];
      // Élagage doux : pour chaque (acteur, propriétaires source), garder le coût minimal.
      const best=new Map();
      for(const st of next){
        const k=st.actor+'|'+st.sourceOwners.join('');
        if(!best.has(k)||best.get(k).cost>st.cost)best.set(k,st);
      }
      states=[...best.values()];
    }
    if(endpointMustBeUs)states=states.filter(st=>st.sourceOwners.at(-1)==='us');
    if(kind==='partnership')states=states.filter(st=>st.sourceOwners.every(x=>x==='us'));
    if(!states.length)return [];
    const min=Math.min(...states.map(st=>st.cost));
    const uniq=new Map();
    for(const st of states.filter(st=>st.cost===min))uniq.set(st.expanded.join('¦'),st.expanded);
    return [...uniq.values()];
  }

  let partnershipCount=0,tableCount=0,scenarioACount=0,noRouteCount=0,multiRouteCount=0;
  for(const g of G){
    if(String(g?.mode)!=='4')continue;
    let kind='table';
    if(g.scenario==='A — Notre camp ouvre / silence adverse'){
      scenarioACount++;
      kind=scenarioARouteKind(g);
    }
    g.route_kind_v92=kind;
    if(kind==='partnership')partnershipCount++; else tableCount++;
    const routes=expandDisplayRoutes(g);
    g.display_routes_v92=routes;
    if(!routes.length)noRouteCount++;
    if(routes.length>1)multiRouteCount++;
  }

  window.JESS_ROUTE_V92={
    version:'V92',semantic_barriers:semanticBarriers,
    route_kind_policy:'canonical four-seat expansion; only opponent Pass may be implicit; meaningful Jess endpoints belong to our camp',
    scenario_a_count:scenarioACount,partnership_group_count:partnershipCount,table_group_count:tableCount,
    no_display_route_count:noRouteCount,multi_display_route_count:multiRouteCount,
    meaningful_mode4_count:G.filter(g=>String(g?.mode)==='4'&&meaningful(g)).length
  };
})();
