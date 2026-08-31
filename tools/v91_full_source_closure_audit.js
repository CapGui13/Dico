const fs=require('fs'),vm=require('vm');
const ctx={window:{}};vm.createContext(ctx);
vm.runInContext(fs.readFileSync('jess-runtime.js','utf8'),ctx);
const base=ctx.window.JESS_DB.dictionary.length;
const original=ctx.window.JESS_DB.dictionary.slice();
vm.runInContext(fs.readFileSync('jess-source-closure-v90.js','utf8'),ctx);
const after90=ctx.window.JESS_DB.dictionary.length;
vm.runInContext(fs.readFileSync('jess-source-closure-v91.js','utf8'),ctx);
const after91=ctx.window.JESS_DB.dictionary.length;
const roleCount=original.flatMap(g=>g.definitions||[]).filter(d=>d.role_v48==='continuation_rule').length;
const structural=JSON.parse(fs.readFileSync('audit/V83_REMAINING_STRUCTURAL_153.json','utf8'));
function active(g){return (g.definitions||[]).filter(d=>!d.exclude_from_primary_v5 && d.role_v48!=='continuation_rule')}
function meaningful(g){return active(g).some(d=>String(d.definition||'').trim()) || (g.definition_summaries||[]).some(s=>String(s).trim()) || !!g.fallback_v12?.meaning || !!g.structural_v13?.text}
const G=ctx.window.JESS_DB.dictionary;
let exactCovered=0;for(const it of structural){const seq=it.sequence||it.seq||it.sequence_canon; if(seq && G.some(g=>g.sequence===seq && !g.hidden_v12 && meaningful(g))) exactCovered++;}
const meta=ctx.window.JESS_SOURCE_CLOSURE_V91;
console.log(JSON.stringify({base,after_v90:after90,after_v91:after91,v91_added:meta.added,v91_skipped:meta.skipped.length,continuation_rule_total:roleCount,structural_total:structural.length,structural_exact_covered:exactCovered,v91_unique_sequences:new Set(meta.groups.map(g=>g.sequence)).size},null,2));
