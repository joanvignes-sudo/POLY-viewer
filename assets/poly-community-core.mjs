/* Public, deterministic links. No account tokens or visitor data are stored. */
export const SITE = 'https://joanvignes-sudo.github.io/POLY-viewer/';
export const REPO = 'https://github.com/joanvignes-sudo/POLY-viewer';
export const KINDS = {page:'Parcours',structure:'Structure',relation:'Relation',model:'Modèle',observation:'Observation',route:'Mécanisme'};
export const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('œ','oe').replaceAll('æ','ae');
const ALIASES = {cerveau:['brain','cerebral'],coeur:['heart','cardiaque'],os:['bone','skeletal'],muscle:['muscular'],nerf:['nerve','nervous'],foie:['liver'],rein:['kidney'],poumon:['lung'],sucre:['glucose'],energie:['atp','metabolique'],yeux:['pupille','lumiere','eye'],froid:['thermique','temperature']};
export function searchRecords(records, query='', kind='') {
 const words=normalize(query).trim().split(/\s+/).filter(Boolean);
 const results=records.filter(r=>(!kind||r.kind===kind)&&words.every(word=>{
  const hay=normalize([r.title,r.summary,r.id,...(r.keywords||[])].join(' '));
  return [word,...(ALIASES[word]||[])].some(term=>term.length<=2?hay.split(/[^a-z0-9]+/).includes(term):hay.includes(term));
 }));
 const priority={model:0,observation:1,route:2,page:3,relation:4,structure:5};
 const score=r=>words.reduce((sum,w)=>sum+([w,...(ALIASES[w]||[])].some(term=>normalize(r.title).includes(term))?1:0),0);
 return results.sort((a,b)=>score(b)-score(a)||priority[a.kind]-priority[b.kind]||a.title.localeCompare(b.title,'fr'));
}
export function ficheURL(id,base=SITE){const u=new URL('fiche.html',base);u.searchParams.set('id',id);return u.href;}
export function canonicalURL(value,fallback=SITE){
 const u=new URL(value,fallback),base=new URL(SITE);
 // Only reader state with an explicit public contract is shareable.
 const path=u.pathname.includes('/POLY-viewer/')?u.pathname.split('/POLY-viewer/')[1]:u.pathname.replace(/^\//,'');
 const out=new URL(path,base),allowed=path.endsWith('body-light.html')?['structure','q','system','view']:path.endsWith('metabolic-network-lab.html')?['node','edge','route']:path.endsWith('experience-lumiere.html')?['level','duration','delay']:path==='fiche.html'?['id']:path==='connaissances.html'?['q','kind']:[];
 for(const key of allowed)if(u.searchParams.has(key))out.searchParams.set(key,u.searchParams.get(key));
 if(u.hash && !/[?=&]/.test(u.hash))out.hash=u.hash;
 return out.href;
}
export function discussionURL(id=''){
 const u=new URL(REPO+'/issues');u.searchParams.set('q','is:issue '+(id?'in:title "[POLY '+id+']"':''));return u.href;
}
export function citation(record,registry,url=ficheURL(record.id)){
 return `POLY — ${record.title}. Référence ${record.id}. Version ${registry.version}; registre ${registry.revision}. ${url} (consulté le ${new Date().toISOString().slice(0,10)}). Sources et limites : ${ficheURL(record.id)}`;
}
export function proposalURL(record,registry,url=ficheURL(record.id),kind='Précision ou correction'){
 const u=new URL(REPO+'/issues/new');
 u.searchParams.set('template','contribution-contextuelle.md');
 u.searchParams.set('title',`[POLY ${record.id}] ${kind}`);
 u.searchParams.set('body',`## Référence POLY\n- Identifiant : ${record.id}\n- Fiche : ${ficheURL(record.id)}\n- Vue partagée : ${url}\n- Version : ${registry.version}\n- Révision du registre : ${registry.revision}\n\n## Contribution\n${kind}\n\nDécrire ici le point à préciser, corriger ou discuter.\n\n## Sources et contexte\nRéférence, DOI ou URL ; espèce, préparation, échelle, unités et limites pertinentes. Distinguer observation, hypothèse et résultat de modèle.\n\n## Proposition de modification ou de test\nIndiquer ce qui changerait et comment l'examiner.\n\n## Présentation facultative\nDomaine de pratique ou de recherche (déclaratif).\n\nCet échange est public. Ne pas joindre de données personnelles de santé. Le statut professionnel n'est pas vérifié par POLY.`);
 return u.href;
}
