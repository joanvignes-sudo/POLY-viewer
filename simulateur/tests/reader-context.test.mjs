import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {anatomyId,bodyReaderState,metabolicReaderState,lightReaderState,readerURL,publishReaderContext} from '../web/reader-context.mjs';
import {makeLiteCatalogue,filterLite,GROUPS} from '../web/body-light-core.mjs';
import {validateCatalog,chooseScenario,shiftContrast} from '../web/experience-lumiere.mjs';
const meta=JSON.parse(gunzipSync(fs.readFileSync(new URL('../models/body-display.json.gz',import.meta.url))));
const catalogue=makeLiteCatalogue(meta);
const graph=JSON.parse(fs.readFileSync(new URL('../web/metabolic-network-data.json',import.meta.url)));

test('anatomical links retain source identity after metadata reordering',()=>{
 const reversed=makeLiteCatalogue({...meta,structures:[...meta.structures].reverse()});
 assert.equal(new Set(catalogue.records.map(r=>r.id)).size,918);
 for(const r of catalogue.records){
  const other=reversed.records.find(x=>x.id===r.id);
  assert.equal(other.name,r.name);assert.deepEqual(other.path,r.path);
 }
 assert.throws(()=>anatomyId({node:null}),/Identifiant/);
 const duplicate=structuredClone(meta);duplicate.structures[1].node=duplicate.structures[0].node;
 assert.throws(()=>makeLiteCatalogue(duplicate),/dupliqués/);
});

test('French anatomy search finds source structures and keeps sidedness',()=>{
 const heart=filterLite(catalogue,{system:'all',query:'cœur'});
 assert.ok(heart.length);assert.ok(heart.every(r=>r.search.includes('heart')));
 const left=filterLite(catalogue,{system:'all',query:'tibia gauche'});
 const right=filterLite(catalogue,{system:'all',query:'tibia droit'});
 assert.ok(left.some(r=>r.name==='VH_M_tibia_L'));
 assert.ok(right.some(r=>r.name==='VH_M_tibia_R'));
 assert.ok(!left.some(r=>r.name==='VH_M_tibia_R'));
 assert.ok(!right.some(r=>r.name==='VH_M_tibia_L'));
});

test('body link restores exact structure, filter and projection without trusting arbitrary query keys',()=>{
 const record=catalogue.records.find(r=>r.name==='VH_M_tibia_L');
 const url=readerURL('body-light.html',{structure:record.id,system:'skeletal',q:'tibia gauche',view:'side',patient:'private'});
 assert.deepEqual(bodyReaderState(url,catalogue,GROUPS),{structure:record.id,system:'skeletal',query:'tibia gauche',view:'side'});
 assert.equal(new URL(url).searchParams.has('patient'),false);
 const bad=bodyReaderState('?structure=anatomy:node:999999&system=unknown&view=webgl&q='+ 'a'.repeat(160),catalogue,GROUPS);
 assert.equal(bad.structure,'');assert.equal(bad.system,'skeletal');assert.equal(bad.view,'front');assert.equal(bad.query.length,120);
});

test('metabolic deep links only select public graph objects',()=>{
 const node=graph.nodes[0].id,edge=graph.edges[0].id,route=graph.routes[0].id;
 assert.deepEqual(metabolicReaderState(readerURL('metabolic-network-lab.html',{route,node}),graph),{route,node,edge:''});
 assert.deepEqual(metabolicReaderState(readerURL('metabolic-network-lab.html',{route,edge}),graph),{route,node:'',edge});
 assert.deepEqual(metabolicReaderState('?node=missing&edge=missing&route=missing&series=reserved',graph),{route:'serine',node:'',edge:''});
 assert.equal(new URL(readerURL('metabolic-network-lab.html',{route,series:'reserved',point:3})).searchParams.has('series'),false);
});

test('all supported light variants roundtrip and unsupported values return safe defaults',()=>{
 const catalog=validateCatalog(JSON.parse(fs.readFileSync(new URL('../web/experience-lumiere.json',import.meta.url))));
 for(const level of [5.3,5.8,7.3,9.6,13.3])for(const duration of [1,3,5])for(const delay of [0,.1,.2]){
  const state={level,duration,delay};assert.deepEqual(lightReaderState(readerURL('experience-lumiere.html',state)),state);
  const scenario=chooseScenario(catalog,level,duration),shifted=shiftContrast(scenario.statistical_contrast_mm,delay);
  assert.equal(shifted.length,catalog.time_recording_s.length);
  assert.ok(shifted.every(Number.isFinite));
 }
 assert.deepEqual(lightReaderState('?level=Infinity&duration=-1&delay=.3'),{level:9.6,duration:5,delay:0});
 assert.deepEqual(lightReaderState('?level=not-a-number&duration=0&delay=null'),{level:9.6,duration:5,delay:0});
 assert.throws(()=>readerURL('../private.html',{}),/inconnu/);
});

test('shared context excludes local preview gates and private inputs while local history preserves its gate',()=>{
 const events=[],updates=[];
 const originalWindow=globalThis.window,originalEvent=globalThis.CustomEvent;
 globalThis.CustomEvent=class{constructor(type,{detail}){this.type=type;this.detail=detail;}};
 globalThis.window={location:{href:'http://localhost:8137/simulateur/web/metabolic-network-lab.html?public=1&series=reserved'},history:{replaceState(_state,_title,url){updates.push(String(url));}},dispatchEvent(event){events.push(event);}};
 try{
  const detail=publishReaderContext({filename:'metabolic-network-lab.html',state:{node:'supply',series:'reserved'},id:'metabolic:node:supply',title:'Apports sanguins'});
  assert.equal(detail.url,'https://joanvignes-sudo.github.io/POLY-viewer/simulateur/web/metabolic-network-lab.html?node=supply');
  assert.equal(new URL(updates[0]).searchParams.get('public'),'1');
  assert.equal(new URL(updates[0]).searchParams.has('series'),false);
  assert.equal(events[0].type,'poly:context');assert.equal(window.POLY_CONTEXT,detail);
 }finally{if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;if(originalEvent===undefined)delete globalThis.CustomEvent;else globalThis.CustomEvent=originalEvent;}
});
