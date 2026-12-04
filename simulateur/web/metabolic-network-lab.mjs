import {metabolicReaderState,publishReaderContext} from './reader-context.mjs';
import {localResearchAvailable} from './publication-context.mjs';
import {INQUIRY,pilotEvidence,evidenceClass,EVIDENCE_LABELS,nodeUncertainty} from './metabolic-inquiry.mjs';
import {validateGraph,validateObservations,visualEncoding,boundaryReason,outgoing,canAnimate,digestHex,catalogueDigest,loadLocalObservations} from './metabolic-network-core.mjs';
const localResearch=localResearchAvailable(location.href);
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const el=(tag,attrs={})=>{const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
const contextNames={documentary:'Repères documentaires · contextes à qualifier',astrocyte_culture:'Culture astrocytaire',neuronal_culture:'Préparation neuronale de l’étude citée',mouse_tissue:'Tissu / cerveau de souris',mouse_synaptic:'Souris · synapses hippocampiques',human_blood_region:'Humain · sang / région cérébrale',rat_astrocyte_separate:'Astrocytes de rat · culture séparée',rat_neuron_separate:'Neurones de rat · culture séparée'};
const kindNames={matter:'Matière',reaction:'Réaction',energy:'Énergie',signal:'Signal',regulation:'Régulation',environment:'Condition de milieu',observation:'Observation'};
let reconstructionModule=null,reconstructionResult=null;
let graph,observations=null,route=null,routeIndex=0,selectedEdge=null,selectedNode=null,series=null,point=0,mode='documentary',playing=false,phase=0,last=null,raf=null,sourceElapsed=0,disposed=false,pausedByLifecycle=false,controller=null,generation=0,timeout=null,diagnostic={stage:'catalogue',loads:0,frames:0};
let restoringLocation=false,sharedKind=null,sharedItem=null;
function shareSelection(kind,item,historyMode='push'){
 sharedKind=kind;sharedItem=item;
 const state={route:route?.id};if(kind==='node')state.node=item.id;else if(kind==='edge')state.edge=item.id;
 publishReaderContext({filename:'metabolic-network-lab.html',state,id:`metabolic:${kind}:${item.id}`,title:item.title||item.label,historyMode:restoringLocation?false:historyMode});
}
function restoreLocation(){
 if(!graph)return;const state=metabolicReaderState(location.href,graph);restoringLocation=true;
 try{routeChoose(state.route);if(state.node)chooseNode(state.node);else if(state.edge)chooseEdge(graph.edges.find(e=>e.id===state.edge));}
 finally{restoringLocation=false;}
 shareSelection(sharedKind,sharedItem,'replace');
}
window.addEventListener('popstate',restoreLocation);
const startupController=new AbortController();const startupTimer=setTimeout(()=>startupController.abort(),30000);
const paths=new Map(),groups=new Map();const motion=matchMedia('(prefers-reduced-motion: reduce)');
function stop(){playing=false;if(raf!==null)cancelAnimationFrame(raf);raf=null;last=null;$('pause').disabled=true;$('play').disabled=!graph;$('read-data').textContent='Relire les points';}
function status(text){$('status').textContent=text;}
function resetView(){if(graph)$('map').setAttribute('viewBox',`0 0 ${graph.layout.width} ${graph.layout.height}`);}
function focus(){if(!selectedEdge)return;const a=graph.nodes.find(n=>n.id===selectedEdge.from).position,b=graph.nodes.find(n=>n.id===selectedEdge.to).position;const width=Math.max(680,Math.abs(a[0]-b[0])+250),height=Math.max(430,Math.abs(a[1]-b[1])+200);$('map').setAttribute('viewBox',`${(a[0]+b[0]-width)/2} ${(a[1]+b[1]-height)/2} ${width} ${height}`);}
function pathFor(e,bend=0){const a=graph.nodes.find(n=>n.id===e.from).position,b=graph.nodes.find(n=>n.id===e.to).position;const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,curve=(e.from===e.to?120:Math.abs(dy)<70?35:55)+bend;return `M${a[0]},${a[1]} C${a[0]+dx*.34-dy/len*curve},${a[1]+dy*.34+dx/len*curve} ${a[0]+dx*.66-dy/len*curve},${a[1]+dy*.66+dx/len*curve} ${b[0]},${b[1]}`;}
function sourceLinks(ids){$('sources').replaceChildren(...ids.map(id=>{const s=graph.sources[id],a=document.createElement('a');a.className='source-link';a.href=s.url||'https://doi.org/'+s.doi;a.target='_blank';a.rel='noopener';a.textContent=s.title+' ↗';a.title=s.license;return a;}));}
function evidence(id){
 $('evidence').replaceChildren();for(const card of graph.evidence_cards??[]){if(!card.nodes.includes(id))continue;const d=document.createElement('details'),summary=document.createElement('summary');summary.textContent=card.title;d.append(summary);for(const text of [card.preparation,card.finding,'Limite : '+card.limit,'Données numériques : '+(card.numerical_source_received?'réception documentée':'non reçues dans cette fiche')]){const p=document.createElement('p');p.textContent=text;d.append(p);}$('evidence').append(d);}
}

function showLocalUncertainty(ids){const notes=[...new Set(ids.map(nodeUncertainty).filter(Boolean))];$('local-uncertainty').hidden=notes.length===0;$('local-uncertainty').textContent=notes.join(' ');}
function renderPilotEvidence(){
 const receipt=pilotEvidence(observations);$('inquiry-verdict').textContent=receipt.reason;
 $('pilot-receipt').textContent=`${receipt.received}/${receipt.total} séries du pilote chargées · ${localResearch?'réception locale disponible':'séries conservées dans l’atelier local'} · aucune prédiction quantitative NMDA disponible.`;
 $('pilot-series').replaceChildren();for(const item of receipt.series){const row=document.createElement('div');row.className='pilot-row';const p=document.createElement('p');p.textContent=item.title+' — '+(item.received?`${item.points} points sources, ${item.missing} manquants · ${item.unit}`:'non reçue dans cette session');const b=document.createElement('button');b.textContent=item.received?'Voir la courbe reçue':'Données non chargées';b.disabled=!item.received;b.onclick=()=>{selectSeries(item.id);$('observation').scrollIntoView({behavior:'instant',block:'center'});};row.append(p,b);$('pilot-series').append(row);}
 $('pilot-gaps').replaceChildren(...receipt.missing_qualifications.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
}
function buildInquiry(){
 for(const [id,text]of [['inquiry-question',INQUIRY.question],['inquiry-preparation',INQUIRY.preparation],['inquiry-goal',INQUIRY.goal],['inquiry-boundary',INQUIRY.boundary]])$(id).textContent=text;
 const grid=document.createElement('div');grid.className='mechanism-grid';
 for(const m of INQUIRY.mechanisms){const card=document.createElement('article');card.className='mechanism';const h=document.createElement('h3');h.textContent=m.label;card.append(h);for(const [text,style]of [[m.scope,'badge'],[m.chain,''],['Résultat publié : '+m.finding,''],[m.unknown,'uncertainty'],[m.falsifier,'']]){const p=document.createElement('p');p.textContent=text;p.className=style;card.append(p);}const a=document.createElement('a');a.href=m.source;a.target='_blank';a.rel='noopener';a.textContent=m.citation+' ↗';const b=document.createElement('button');b.textContent='Repérer cette voie sur la carte';b.dataset.mechanism=m.id;b.onclick=()=>{$('route').value=m.route;routeChoose(m.route);$('map').scrollIntoView({behavior:'instant',block:'center'});};card.append(a,document.createElement('br'),b);grid.append(card);}
 $('inquiry-mechanisms').append(grid);
 for(const c of INQUIRY.challenges){const row=document.createElement('tr');for(const text of [c.intervention,c.a,c.b,c.controls]){const td=document.createElement('td');td.textContent=text;row.append(td);}$('challenge-table').querySelector('tbody').append(row);}
 for(const section of ['mechanisms','evidence','challenges'])$('tab-'+section).onclick=()=>{for(const key of ['mechanisms','evidence','challenges']){$('inquiry-'+key).hidden=section!==key;$('tab-'+key).setAttribute('aria-expanded',String(section===key));}};
 renderPilotEvidence();
}

function refreshReconstruction(){
 if(!reconstructionModule)return;reconstructionResult=reconstructionModule.assessReconstruction(graph,observations);const r=reconstructionResult;document.querySelector('.calculation-badge').textContent='Calcul synthétique P7/P8 exécuté · aucune sortie NMDA calculée';
 $('reconstruction-status').textContent=`${r.crossings.length} croisements recensés · noyau P7/P8 vérifié · aucune chaîne complète calibrée.`;
 $('reconstruction').replaceChildren();const body=document.createElement('details'),head=document.createElement('summary');head.textContent='Bilan du calcul et contraintes manquantes';body.append(head);for(const text of [`Noyau fermé lactate–pyruvate–redox : ${r.kernel.rows_checked} états contrôlés ; aucun glucose ni ATP calculé par ce noyau.`,`${observations?.series.length??0} séries rattachées à leur opérateur. Aucun flux cellulaire identifié ; l’indice sang–cerveau reste régional.`,`${r.kernel.strict_orientation_witnesses.length} orientations de transport retrouvées dans des témoins synthétiques : aucune n’est sélectionnée comme réalité biologique.`,`Pour départager : ${r.necessary_constraints.join(' ; ')}.`]){const p=document.createElement('p');p.textContent=text;body.append(p);}
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Frontières et équations à compléter';details.append(summary);const p=document.createElement('p');p.textContent=r.kernel.missing_modules.join(' · ')+'. Les liens non qualifiés arrêtent le parcours.';details.append(p);body.append(details);$('reconstruction').append(body);
}
async function connectReconstruction(){
 try{for(const r of graph.kernel_sources){const response=await fetch(r.path,{cache:'no-store',signal:startupController.signal});if(!response.ok||await digestHex(await response.arrayBuffer())!==r.sha256)throw Error('Le noyau source a changé.');}if(disposed)return;reconstructionModule=await import('./metabolic-reconstruction.mjs');refreshReconstruction();}
 catch(error){$('reconstruction-status').textContent='Reconstruction non reçue : '+error.message+' Aucun taux remplacé par une valeur fictive.';}
}
function showCrossings(id){$('crossings').replaceChildren();const list=graph.edges.filter(e=>e.from===id||e.to===id);for(const e of list){const b=document.createElement('button');b.textContent=(e.to===id?'Entrée ← ':'Sortie → ')+e.label+' · '+graph.nodes.find(n=>n.id===(e.from===id?e.to:e.from)).title;b.onclick=()=>{stop();mode='documentary';chooseEdge(e);};$('crossings').append(b);}if(!list.length)$('crossings').textContent='Aucune relation recensée dans ce voisinage.';}
function chooseNode(id){stop();selectedNode=id;const n=graph.nodes.find(n=>n.id===id);$('kind').textContent='MAILLON · '+n.id;$('selection').textContent=n.title;$('detail').textContent=n.detail;$('context').textContent='Position de présentation hypothétique · '+n.compartment;sourceLinks(n.source_ids);showCrossings(id);groups.forEach((g,key)=>g.classList.toggle('selected',key===id));$('node-jump').value=id;evidence(id);showLocalUncertainty([id]);shareSelection('node',n);}
function chooseEdge(e,historyMode='push'){
 selectedEdge=e;selectedNode=e.from;phase=0;last=null;
 const position=route?.edges.indexOf(e.id)??-1;if(position>=0)routeIndex=position;
 $('kind').textContent=kindNames[e.kind].toUpperCase()+' · '+EVIDENCE_LABELS[evidenceClass(e)];showLocalUncertainty([e.from,e.to]);$('selection').textContent=e.label;$('detail').textContent=e.detail;$('context').textContent=contextNames[e.context]||e.context;sourceLinks(e.source_ids);showCrossings(e.to);evidence(e.to);
 for(const edge of graph.edges){const v=paths.get(edge.id);v.path.classList.toggle('selected',edge.id===e.id);v.path.classList.toggle('route',route?.edges.includes(edge.id));if(edge.id!==e.id){v.path.setAttribute('d',pathFor(edge));v.path.style.strokeWidth='';}}
 groups.forEach((g,key)=>g.classList.toggle('selected',key===e.from||key===e.to));
 $('reading').textContent=mode==='observations'?'Lecture d’une observation reçue ; aucun effet n’est propagé aux autres liens.':boundaryReason(null,e)||'Ordre de lecture documentaire · ni molécule suivie ni chronologie biologique.';
 renderPulse();if(historyMode)shareSelection('edge',e,historyMode);
}
function pulseStyle(){
 const p=$('pulse');p.setAttribute('transform','');p.setAttribute('fill','#8be9ff');p.setAttribute('stroke-dasharray','none');
 if(mode==='observations'&&series){const v=visualEncoding(series,point);p.setAttribute('rx',v.radius*(v.shape==='ellipse'?1.3:1));p.setAttribute('ry',v.radius*(v.shape==='ellipse'?.75:1));if(v.missing)p.setAttribute('fill','none');paths.get(selectedEdge.id).path.style.strokeWidth=v.width;paths.get(selectedEdge.id).path.setAttribute('d',pathFor(selectedEdge,v.bend));return v;}
 p.setAttribute('rx',9);p.setAttribute('ry',9);if(['signal','regulation'].includes(selectedEdge?.kind)){p.setAttribute('rx',11);p.setAttribute('ry',6);}if(selectedEdge?.kind==='observation')p.setAttribute('fill','none');return null;
}
function renderPulse(){if(!selectedEdge)return;const encoding=pulseStyle(),path=paths.get(selectedEdge.id).path;if(!canAnimate(selectedEdge,encoding)){$('traveller').style.visibility='hidden';return;}
 const progress=encoding?.direction===-1?1-phase:phase;const pos=path.getPointAtLength(path.getTotalLength()*Math.max(0,Math.min(1,progress)));$('traveller').setAttribute('transform',`translate(${pos.x} ${pos.y})`);$('traveller').style.visibility='visible';}
function start(){if(disposed||document.hidden)return;if(mode==='documentary'&&route){const i=route.edges.indexOf(selectedEdge.id);if(i<0)route=null;else routeIndex=i;}if(mode==='observations'&&series&&series.samples[point].value===null){$('reading').textContent='Valeur manquante : aucun état quantitatif animé. Consulter le point suivant manuellement.';return;}
 if(selectedEdge?.status!=='documented'){$('reading').textContent=boundaryReason(null,selectedEdge);return;}
 if(phase>=1)phase=0;playing=true;last=null;sourceElapsed=0;$('pause').disabled=false;$('play').disabled=true;$('read-data').textContent='Lecture des points…';schedule();}
function schedule(){if(playing&&!document.hidden&&!disposed&&raf===null)raf=requestAnimationFrame(frame);}
function frame(ms){raf=null;if(!playing||document.hidden||disposed)return;const dt=last===null?0:Math.min(.1,(ms-last)/1000);last=ms;diagnostic.frames++;phase+=dt/3;
 if(mode==='observations'){
  if(phase>1)phase%=1;sourceElapsed+=dt;
  if(sourceElapsed>=1.2){sourceElapsed=0;if(point+1>=series.samples.length){stop();$('reading').textContent='Fin de la série enregistrée.';}else{point++;showSample();if(series.samples[point].value===null){stop();$('reading').textContent='Valeur source manquante : arrêt, sans interpolation.';}}}
 }else if(phase>=1){phase=1;renderPulse();if(!route||routeIndex+1>=route.edges.length){stop();$('reading').textContent='Fin du parcours recensé. Explorer les croisements pour continuer.';return;}
  const next=graph.edges.find(e=>e.id===route.edges[routeIndex+1]);const reason=boundaryReason(selectedEdge,next);stop();routeIndex++;chooseEdge(next,'replace');if(reason){$('reading').textContent=reason+' Le bouton de lecture ne modifie aucune valeur.';return;}start();return;
 }
 renderPulse();schedule();}
function routeChoose(id){stop();mode='documentary';route=graph.routes.find(r=>r.id===id);routeIndex=0;$('route').value=id;chooseEdge(graph.edges.find(e=>e.id===route.edges[0]),false);resetView();shareSelection('route',route);}
function selectSeries(id){stop();series=observations.series.find(s=>s.id===id);if(!series)return;mode='observations';point=0;$('observation').hidden=false;$('series-title').textContent=series.title;chooseEdge(graph.edges.find(e=>e.id===series.edge_id));showSample();trace();focus();}
function showSample(){
 const v=series.samples[point];$('value').textContent=v.value===null?'Valeur manquante':new Intl.NumberFormat('fr',{maximumSignificantDigits:6}).format(v.value);const unit=document.createElement('small');unit.textContent=' '+series.unit;$('value').append(unit);
 $('point-label').textContent=v.label+(v.SE!==undefined?' · SE '+v.SE+' · n='+v.n:'')+(v.n_numeric!==undefined?' · '+v.n_numeric+'/'+v.n_expected+' colonnes numériques':'');$('series-limit').textContent=series.detail;
 $('environment').textContent=v.environment?`Contexte publié : pH ${v.environment.pH} ; lactate artériel ${v.environment.arterial_lactate_mmol_L} mmol/L ; glucose cérébral ${v.environment.glucose_use_mmol_min} mmol/min ; oxygène ${v.environment.oxygen_use_ml_min} mL/min.`:'';
 $('encoding').textContent='Taille / épaisseur : valeur relative dans cette seule série ; aucune comparaison de taille entre préparations. '+(series.direction==='signed_net_blood_region'?'Sens : signe de l’indice net sang–région ; courbure : pH publié, pas déformation d’un vaisseau.':'Ellipse : signal d’observation, jamais quantité de molécules transportées.');
 $('previous-point').disabled=point===0;$('next-point').disabled=point===series.samples.length-1;renderPulse();trace();
}
function trace(){if(!series)return;const host=$('trace');host.replaceChildren();const valid=series.samples.filter(s=>s.value!==null),min=Math.min(...valid.map(s=>s.value)),max=Math.max(...valid.map(s=>s.value)),range=max-min||1;
 host.append(el('path',{d:'M24 8 V94 H310',fill:'none',stroke:'#426183','stroke-width':1}));let d='',move=true;
 series.samples.forEach((v,i)=>{if(v.value===null){move=true;return;}const x=26+i/(series.samples.length-1||1)*278,y=90-(v.value-min)/range*76;d+=(move?'M':'L')+x+' '+y+' ';move=false;host.append(el('circle',{cx:x,cy:y,r:i===point?4:2,fill:i===point?'#dcfbff':'#3f99ef'}));});
 if(series.x_kind==='source_minutes')host.prepend(el('path',{d,fill:'none',stroke:'#4ca9f3','stroke-width':1}));
 for(const [x,y,text]of [[25,112,series.samples[0].label],[235,112,series.samples.at(-1).label],[2,8,max.toPrecision(3)],[2,95,min.toPrecision(3)]]){const t=el('text',{x,y,fill:'#a8c4e5','font-size':9});t.textContent=text;host.append(t);}}
async function observationsLoad(){
 if(!localResearch)return;
 const request=++generation;controller?.abort();controller=new AbortController();const active=controller;clearTimeout(timeout);timeout=setTimeout(()=>active.abort(),30000);$('load-data').disabled=true;$('load-pilot').disabled=true;$('pilot-load-status').textContent='Vérification des ressources locales…';$('data-status').textContent='Vérification du manifeste, des empreintes et des contextes…';diagnostic.loads++;
 try{const data=await loadLocalObservations(graph,{signal:active.signal});if(disposed||request!==generation)return;pilotEvidence(data);observations=data;$('series').replaceChildren(new Option('Choisir une observation',''),...data.series.map(s=>new Option(s.title,s.id)));$('series').disabled=false;$('data-status').textContent=data.series.length+' séries vérifiées · préparations séparées · aucune propagation calculée.';$('admissions').replaceChildren(...data.admissions.map(a=>{const p=document.createElement('p');p.textContent=a.status;return p;}));diagnostic.observations='verified';refreshReconstruction();renderPilotEvidence();$('pilot-load-status').textContent='Réception vérifiée ; consulter les séries et leurs limites ci-dessous.';}
 catch(error){if(disposed||request!==generation)return;$('data-status').textContent=(error.name==='AbortError'?'Lecture interrompue ou délai dépassé.':error.message)+' Reprise explicite disponible.';diagnostic.observations=error.message;$('pilot-load-status').textContent=$('data-status').textContent;}
 finally{if(request===generation){clearTimeout(timeout);controller=null;$('load-data').disabled=false;$('load-pilot').disabled=false;}}
}
function build(){
 for(const [title,y,h]of [['APPORTS ET OBSERVATION RÉGIONALE',24,150],['ASTROCYTE · REPÈRES CONCEPTUELS',215,245],['MILIEU EXTRACELLULAIRE',465,105],['NEURONE · REPÈRES CONCEPTUELS',590,305],['LECTURES ET PHÉNOMÈNES',910,130]]){$('lanes').append(el('rect',{x:20,y,width:1680,height:h,rx:23,class:'lane'}));const text=el('text',{x:40,y:y+23,class:'lane-label'});text.textContent=title;$('lanes').append(text);}
 for(const e of graph.edges){const path=el('path',{d:pathFor(e),class:'edge '+evidenceClass(e)+(e.status!=='documented'?' boundary':''),'data-edge':e.id});const hit=el('path',{d:pathFor(e),class:'edge-hit',tabindex:0,role:'button','aria-label':e.label+' · '+kindNames[e.kind]+' · '+e.status});const title=el('title');title.textContent=e.detail;hit.append(title);const action=()=>{stop();mode='documentary';chooseEdge(e);};hit.onclick=action;hit.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();action();}};$('links').append(path,hit);paths.set(e.id,{path,hit});}
 for(const n of graph.nodes){const [x,y]=n.position,g=el('g',{transform:`translate(${x} ${y})`,class:'node'+(nodeUncertainty(n.id)?' uncertain':''),tabindex:0,role:'button','aria-label':n.title,'data-node':n.id});g.append(el('circle',{r:26,class:'node-halo'}),el('circle',{r:11,class:'node-dot'}));if(nodeUncertainty(n.id)){const title=el('title');title.textContent=nodeUncertainty(n.id);g.append(title);}const words=(n.title+(nodeUncertainty(n.id)?' · lieu ?':'')).split(' '),lines=[''];for(const w of words){if((lines.at(-1)+' '+w).length>22)lines.push(w);else lines[lines.length-1]+=(lines.at(-1)?' ':'')+w;}lines.forEach((line,i)=>{const t=el('text',{x:0,y:33+i*19,'text-anchor':'middle',class:'node-label'});t.textContent=line;g.append(t);});g.onclick=()=>chooseNode(n.id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseNode(n.id);}};$('nodes').append(g);groups.set(n.id,g);}
 $('route').replaceChildren(...graph.routes.map(r=>new Option(r.title,r.id)));$('node-jump').replaceChildren(new Option('Choisir un maillon',''),...graph.nodes.map(n=>new Option(n.title,n.id)));
 $('route').value='serine';for(const id of ['route','node-jump','play','next','fit','focus'])$(id).disabled=false;for(const id of ['load-data','load-pilot'])$(id).disabled=!localResearch;if(!localResearch){$('load-data').textContent='Séries de recherche non publiées';$('load-pilot').textContent='Séries consultables dans l’atelier local';$('data-status').textContent='Cette version publique présente les mécanismes, les références et les limites. Les séries locales et les données réservées ne sont pas publiées.';}$('coverage').textContent=`${graph.nodes.length} maillons · ${graph.edges.length} relations · ${graph.routes.length} parcours`;
 buildInquiry();restoreLocation();if(innerWidth<600)focus();status('Catalogue historique raccordé · repère hypothétique · données locales à vérifier.');diagnostic.stage='ready';
}
$('route').onchange=()=>routeChoose($('route').value);$('node-jump').onchange=()=>{$('node-jump').value&&chooseNode($('node-jump').value);};$('play').onclick=()=>{mode='documentary';start();};$('pause').onclick=stop;$('next').onclick=()=>{stop();mode='documentary';if(route){routeIndex=(routeIndex+1)%route.edges.length;chooseEdge(graph.edges.find(e=>e.id===route.edges[routeIndex]));}};$('fit').onclick=resetView;$('focus').onclick=focus;$('load-data').onclick=observationsLoad;$('load-pilot').onclick=observationsLoad;$('series').onchange=()=>selectSeries($('series').value);
$('previous-point').onclick=()=>{stop();if(series&&point>0){mode='observations';point--;chooseEdge(graph.edges.find(e=>e.id===series.edge_id));showSample();}};$('next-point').onclick=()=>{stop();if(series&&point+1<series.samples.length){mode='observations';point++;chooseEdge(graph.edges.find(e=>e.id===series.edge_id));showSample();}};$('read-data').onclick=()=>{if(!series)return;stop();mode='observations';if(point===series.samples.length-1)point=0;chooseEdge(graph.edges.find(e=>e.id===series.edge_id));showSample();start();};
document.addEventListener('visibilitychange',()=>{if(document.hidden){pausedByLifecycle=playing;stop();}else if(pausedByLifecycle){pausedByLifecycle=false;$('reading').textContent='Retour à la page : lecture en pause, reprise volontaire.';}});
window.addEventListener('pagehide',()=>{disposed=true;generation++;startupController.abort();clearTimeout(startupTimer);controller?.abort();clearTimeout(timeout);stop();});window.addEventListener('pageshow',event=>{if(event.persisted){disposed=false;status('Retour : catalogue conservé, lecture en pause.');}});motion.addEventListener('change',()=>{if(motion.matches)stop();});
window.POLY_METABOLIC={snapshot:()=>({ready:diagnostic.stage==='ready',nodes:graph?.nodes.length,edges:graph?.edges.length,route:route?.id,edge:selectedEdge?.id,mode,playing,pending_frame:raf!==null,frames:diagnostic.frames,observations:observations?.series.length??0,series:series?.id,point,encoding:series&&mode==='observations'?visualEncoding(series,point):null,edge_geometry:selectedEdge?paths.get(selectedEdge.id).path.getAttribute('d'):null,quantitative_propagation:false,biological_clock:null,hypothetical_layout:graph?.layout.kind}),graph:()=>structuredClone(graph),observations:()=>structuredClone(observations),reconstruction:()=>structuredClone(reconstructionResult),inquiry:()=>pilotEvidence(observations)};
try{
 const initial=await fetch('case-pellerin.json',{cache:'no-store',signal:startupController.signal});if(!initial.ok)throw Error('Catalogue historique indisponible');const bytes=await initial.arrayBuffer();const response=await fetch('metabolic-network-data.json',{cache:'no-store',signal:startupController.signal});if(!response.ok)throw Error('Réseau indisponible');const candidate=await response.json();if(await catalogueDigest(bytes)!==candidate.case_sha256)throw Error('Le catalogue historique a changé : raccord à requalifier.');if(disposed)throw new DOMException('Page quittée','AbortError');graph=validateGraph(candidate,JSON.parse(new TextDecoder().decode(bytes)));build();await connectReconstruction();
}catch(error){if(!disposed){diagnostic.stage='failed';status('Réseau non reçu : '+error.message+' Aucun état biologique calculé.');$('reload').hidden=false;}}finally{clearTimeout(startupTimer);}
$('reload').onclick=()=>location.reload();
