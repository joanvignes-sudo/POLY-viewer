import {SITE,ficheURL,canonicalURL,citation,proposalURL,discussionURL} from './poly-community-core.mjs';
export const rootURL=new URL('../',import.meta.url);
let registryPromise;
export function knowledge(){return registryPromise??=fetch(new URL('assets/poly-knowledge.json',rootURL)).then(r=>{if(!r.ok)throw Error('Registre indisponible');return r.json();});}
export function element(tag,text,className){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(className)el.className=className;return el;}
export function link(text,url,className){const a=element('a',text,className);a.href=url;return a;}
export async function copyText(text,status){
 try{await navigator.clipboard.writeText(text);status.textContent='Copié dans le presse-papiers.';}
 catch{status.replaceChildren(element('span','Copie manuelle : '));const field=element('textarea');field.value=text;field.readOnly=true;field.setAttribute('aria-label','Texte à copier');status.append(field);field.focus();field.select();}
}
let latest=window.POLY_CONTEXT||null,refresh=()=>{};
window.addEventListener('poly:context',event=>{latest=event.detail;refresh();});
function init(){
 const host=document.getElementById('poly-context');if(!host||window.self!==window.top)return;
 const disclosure=host.closest('details');let started=false;
 async function open(){
 if(!disclosure.open||started)return;started=true;
 try{
  const data=await knowledge(),pagePath=decodeURI(location.pathname).slice(rootURL.pathname.length)||'index.html';
  const page=data.records.find(r=>r.kind==='page'&&r.path.split('?')[0]===pagePath);
  refresh=()=>{
   const record=data.records.find(r=>r.id===latest?.id)||page;if(!record)return;
   const publicURL=canonicalURL(latest?.url||location.href),status=element('p','','poly-copy-status');status.setAttribute('role','status');
   const title=element('p',record.title,'poly-context-title');
   const actions=element('div',null,'poly-context-actions');
   actions.append(link('Fiche, sources et limites',ficheURL(record.id,rootURL)));
   for(const [label,value] of [['Copier le lien',publicURL],['Citer cette référence',citation(record,data,publicURL)]]){const b=element('button',label);b.type='button';b.onclick=()=>copyText(value,status);actions.append(b);}
   actions.append(link('Lire les échanges',discussionURL(record.id)),link('Apporter une précision',proposalURL(record,data,publicURL)));
   host.replaceChildren(element('p','Garder le fil','poly-context-kicker'),title,actions,status);
  };refresh();
 }catch{host.replaceChildren(element('p','Les fiches sont momentanément indisponibles.'),link('Accéder à l’espace de contribution',new URL('contribuer.html',rootURL)));}
 }
 disclosure.addEventListener('toggle',open);open();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
