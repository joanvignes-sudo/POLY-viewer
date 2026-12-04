import {KINDS,searchRecords,ficheURL,discussionURL,proposalURL,REPO} from './poly-community-core.mjs';
import {knowledge,rootURL,element,link} from './poly-context.mjs';
const $=id=>document.getElementById(id);
const localOnly=r=>/\/(body-region-lab|reference-region-lab|skeleton-region-lab)\.html$/.test(r.path);
const kindLabel=r=>localOnly(r)?'Atelier local':r.id.startsWith('metabolic:node:')?'Maillon':KINDS[r.kind]||r.kind;
async function catalogue(){
 const data=await knowledge(),params=new URL(location.href).searchParams;
 $('knowledge-search').value=params.get('q')||'';$('knowledge-kind').value=Object.hasOwn(KINDS,params.get('kind'))?params.get('kind'):'';
 let limit=24;
 function render(reset=true){
  if(reset)limit=24;
  const results=searchRecords(data.records,$('knowledge-search').value,$('knowledge-kind').value),list=$('knowledge-results');list.replaceChildren();
  for(const record of results.slice(0,limit)){
   const card=element('article',null,'knowledge-card');card.append(element('p',kindLabel(record),'eyebrow'));
   const h=element('h2');h.append(link(record.title,ficheURL(record.id,rootURL)));card.append(h,element('p',record.summary||'Retrouver le contexte, les sources et les échanges associés.'));list.append(card);
  }
  $('knowledge-count').textContent=`${results.length} fiche${results.length===1?'':'s'} trouvée${results.length===1?'':'s'}. ${Math.min(limit,results.length)} affichée${Math.min(limit,results.length)===1?'':'s'}.`;
  $('knowledge-empty').hidden=results.length!==0;$('knowledge-more').hidden=results.length<=limit;
  const u=new URL(location.href);for(const [key,value]of [['q',$('knowledge-search').value],['kind',$('knowledge-kind').value]]){value?u.searchParams.set(key,value):u.searchParams.delete(key);}history.replaceState(null,'',u);
 }
 $('knowledge-search').oninput=()=>render();$('knowledge-kind').onchange=()=>render();$('knowledge-clear').onclick=()=>{$('knowledge-search').value='';$('knowledge-kind').value='';render();$('knowledge-search').focus();};$('knowledge-more').onclick=()=>{limit+=24;render(false);};render();
}
async function fiche(){
 const data=await knowledge(),id=new URL(location.href).searchParams.get('id'),r=data.records.find(r=>r.id===id);
 if(!r){$('fiche-content').replaceChildren(element('h1',id?'Cette référence est introuvable.':'Choisis une fiche pour commencer.'),element('p','Recherche un nom, une structure ou un mécanisme dans le catalogue. Le lien reçu peut aussi contenir un identifiant incomplet.'),link('Rechercher une fiche','connaissances.html','community-button'));return;}
 document.title=`${r.title} · Fiche POLY`;$('fiche-title').textContent=r.title;$('fiche-kind').textContent=kindLabel(r);$('fiche-summary').textContent=r.summary;
 $('fiche-id').textContent=r.id;$('fiche-version').textContent=`${data.version} · registre ${String(data.revision).replace('sha256:','').slice(0,12)}`;
 $('fiche-context').textContent=r.context;$('fiche-limits').textContent=r.limits;
 $('fiche-open').href=new URL(localOnly(r)?'simulateur/web/travaux.html#local':r.path,rootURL);if(localOnly(r))$('fiche-open').textContent='Voir la disponibilité de cet atelier';$('fiche-history').href=`${REPO}/commits/main/${r.sourcePath||r.path.split('?')[0]}`;
 const sources=$('fiche-sources');sources.replaceChildren();
 for(const source of r.sources||[]){const li=element('li');li.append(link(source.title,source.url));sources.append(li);}
 if(!sources.children.length)sources.append(element('li','Les sources détaillées sont à consulter dans le parcours associé. Cette fiche ne constitue pas une validation scientifique.'));
 const related=$('fiche-related');related.replaceChildren();for(const id of r.related||[]){const item=data.records.find(x=>x.id===id);if(item){const li=element('li');li.append(link(item.title,ficheURL(id,rootURL)));related.append(li);}}
 if(!related.children.length)related.append(element('li','Retrouve les autres références dans le catalogue.'));
 $('fiche-discuss').href=discussionURL(r.id);$('fiche-propose').href=proposalURL(r,data);$('fiche-question').href=proposalURL(r,data,ficheURL(r.id),'Question théorique');
 window.POLY_CONTEXT={id:r.id,title:r.title,url:ficheURL(r.id)};window.dispatchEvent(new CustomEvent('poly:context',{detail:window.POLY_CONTEXT}));
}
try{if($('knowledge-results'))await catalogue();if($('fiche-content'))await fiche();}
catch{const area=$('knowledge-count')||$('fiche-content');area.replaceChildren(element('p','Impossible de charger les fiches pour le moment. Recharge la page ou utilise les parcours existants.'),link('Tous les parcours',new URL('simulateur/web/travaux.html',rootURL)));}
