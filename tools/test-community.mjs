import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {canonicalURL,ficheURL,proposalURL,discussionURL,citation,searchRecords,SITE} from '../assets/poly-community-core.mjs';
const registry=JSON.parse(fs.readFileSync(new URL('../assets/poly-knowledge.json',import.meta.url)));
test('public links preserve allowed selection and omit private state',()=>{
 const input='http://127.0.0.1:8137/simulateur/web/metabolic-network-lab.html?edge=blood-glucose&private=participant&public=1';
 assert.equal(canonicalURL(input),SITE+'simulateur/web/metabolic-network-lab.html?edge=blood-glucose');
 assert.equal(canonicalURL(SITE+'fiche.html?id=anatomy%3Anode%3A3&token=secret'),ficheURL('anatomy:node:3'));
});
test('each record can produce a bounded GitHub proposal with reference and revision',()=>{
 for(const r of registry.records){const url=new URL(proposalURL(r,registry));assert.equal(url.origin,'https://github.com');assert.equal(url.searchParams.get('template'),'contribution-contextuelle.md');assert(url.searchParams.get('title').startsWith('[POLY '+r.id+']'));assert(url.searchParams.get('body').includes(registry.revision));assert(url.searchParams.get('body').includes(ficheURL(r.id)));assert(url.href.length<8000);}
});
test('exact topic token is shared by proposal title and discussion search',()=>{
 const r=registry.records.find(x=>x.id==='metabolic:edge:blood-glucose');const proposal=new URL(proposalURL(r,registry));const search=new URL(discussionURL(r.id)).searchParams.get('q');assert(search.includes('in:title "[POLY '+r.id+']"'));assert(proposal.searchParams.get('title').includes('[POLY '+r.id+']'));
});
test('French discovery and kinds narrow actual registry records',()=>{
 assert(searchRecords(registry.records,'cœur','structure').some(r=>/heart/i.test(r.title)));assert(searchRecords(registry.records,'sucre').length);assert(searchRecords(registry.records,'lumière','model').some(r=>r.id==='model:lumiere'));assert.equal(searchRecords(registry.records,'unmotabsentinventé').length,0);
});
test('citation preserves identity version and revision without claiming scientific validation',()=>{
 const r=registry.records.find(x=>x.id==='model:lumiere'),text=citation(r,registry);for(const expected of [r.id,registry.version,registry.revision,ficheURL(r.id)])assert(text.includes(expected));assert(!text.includes('validé'));
});
