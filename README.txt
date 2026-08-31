DICTIONNAIRE JESS V93 — P2 UX + BROWSER GATE
=============================================

Ouvrir index.html dans Chrome/Edge.

V93 part de V92 P1 HARDENING et ferme les derniers P2 utiles avant gel :
- Annuler est isolé par contexte et ne restaure plus une séquence d'un autre mode ;
- la saisie manuelle est stricte et signale les fragments inconnus ;
- les filtres Mixte / Jess / Chailley / Références sont à nouveau accessibles, en bas de la colonne gauche ;
- les 89 routes mode 4 commençant par Passe sont certifiées atteignables (ce point avait déjà été corrigé indirectement par V92) ;
- correction d'un débordement horizontal mobile découvert par le gate navigateur.

Validation :
- tests V93 : 10/10 ;
- gate Chromium desktop/mobile : 27/27 ;
- régressions compatibles V86→V90 + V92 : vertes ;
- route Drury quatre sièges jouée par clics et résolue Jess ;
- pas de saut vertical au rerender ;
- pas d'exception JS pendant le gate ;
- pas de débordement horizontal mobile après interactions ;
- les 4 colonnes de table restent entièrement visibles sur mobile.

Les runtimes métier restent inchangés :
- jess-runtime.js
- external-runtime.js
- external-hints.js
- jess-source-closure-v90.js
- jess-source-closure-v91.js
- jess-route-provenance-v92.js

Voir : RAPPORT_V93.txt, tests/V93_BROWSER_GATE_RESULTS.txt et audit/V93_BROWSER_GATE.json.
