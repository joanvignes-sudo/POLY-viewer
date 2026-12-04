// Only public, validated reader choices belong in a shared URL.
const SITE = 'https://joanvignes-sudo.github.io/POLY-viewer/simulateur/web/';
const params = input => new URL(input, SITE).searchParams;
export const anatomyId = source => {
 if (!Number.isSafeInteger(source.node) || source.node < 0) throw Error('Identifiant source anatomique absent');
 return 'anatomy:node:' + source.node;
};
export function bodyReaderState(input, catalogue, systems) {
 const p=params(input),record=catalogue.records.find(r=>r.id===p.get('structure'));
 const requested=p.get('system'),system=requested==='all'||Object.hasOwn(systems,requested)?requested:(record?.system||'skeletal');
 return {structure:record?.id||'',system,query:(p.get('q')||'').slice(0,120),view:p.get('view')==='side'?'side':'front'};
}
export function metabolicReaderState(input, graph) {
 const p=params(input),route=graph.routes.find(r=>r.id===p.get('route'))?.id||'serine';
 const node=graph.nodes.find(n=>n.id===p.get('node'))?.id||'';
 const edge=node?'':graph.edges.find(e=>e.id===p.get('edge'))?.id||'';
 return {route,node,edge};
}
export function lightReaderState(input) {
 const p=params(input),valid=(key,values,fallback)=>p.has(key)&&values.includes(Number(p.get(key)))?Number(p.get(key)):fallback;
 return {level:valid('level',[5.3,5.8,7.3,9.6,13.3],9.6),duration:valid('duration',[1,3,5],5),delay:valid('delay',[0,.1,.2],0)};
}
export function readerURL(filename,state) {
 const url=new URL(filename,SITE);
 const keys={
  'body-light.html':['structure','system','q','view'],
  'metabolic-network-lab.html':['route','node','edge'],
  'experience-lumiere.html':['level','duration','delay']
 }[filename];
 if(!keys)throw Error('Lecteur public inconnu');
 for(const key of keys)if(state[key]!==undefined&&state[key]!==null&&state[key]!=='')url.searchParams.set(key,String(state[key]));
 return url.href;
}
export function publishReaderContext({filename,state,id,title,historyMode='replace'}) {
 const url=readerURL(filename,state);
 if(historyMode){
  const local=new URL(window.location.href),shared=new URL(url);
  // Keep the explicit public-preview gate locally; never include it in a citation.
  const publicPreview=local.searchParams.get('public')==='1';
  local.search=shared.search;local.hash='';
  if(publicPreview)local.searchParams.set('public','1');
  if(local.href!==window.location.href)window.history[historyMode==='push'?'pushState':'replaceState'](null,'',local);
 }
 const detail={id,title,url};window.POLY_CONTEXT=detail;
 window.dispatchEvent(new CustomEvent('poly:context',{detail}));
 return detail;
}
