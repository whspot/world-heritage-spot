// Downloads the official UNESCO list (dataset whc001, CC BY-SA 4.0) and refreshes names, descriptions and sites.
// Runs in GitHub Actions. A local file can be passed for testing: node tools/update-data.mjs rows.json
import fs from 'fs';
const FIELDS=['id_no','name_en','name_fr','name_es','name_ru','name_ar','name_zh','short_description_en','short_description_fr','short_description_es','short_description_ru','short_description_ar','short_description_zh','category','iso_codes','region','date_inscribed','danger','coordinates'];
const URL_=`https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/json?select=${encodeURIComponent(FIELDS.join(','))}`;
const LANGS=['en','fr','es','ru','ar','zh'];
const REGIONS=['Asia and the Pacific','Europe and North America','Latin America and the Caribbean','Africa','Arab States'];
const CATS={cultural:0,natural:1,mixed:2};
const W=3600,S=W/(2*Math.PI),top=-1146.8425749986252;
const clean=t=>String(t||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#0?39;|&rsquo;/g,'’').replace(/\s+/g,' ').trim();
const rows=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):await (await fetch(URL_)).json();
if(!Array.isArray(rows)||rows.length<1000)throw new Error('Unexpected download: '+(rows.length??typeof rows));
const old=new Map(JSON.parse(fs.readFileSync('data/sites.json','utf8')).map(s=>[s[0],s]));
const names={};for(const l of [...LANGS,'ja']){try{names[l]=JSON.parse(fs.readFileSync(`data/names/${l}.json`,'utf8'))}catch{names[l]={}}}
const out=[],added=[];
for(const r of rows){const id=+r.id_no;if(!id)continue;const prev=old.get(id);
  for(const l of LANGS){const n=clean(r['name_'+l]),d=clean(r['short_description_'+l]).slice(0,600),cur=names[l][id]||[];
    const name=n||cur[0];if(name)names[l][id]=d?[name,d]:[name]}
  const iso=r.iso_codes?String(r.iso_codes).split(',').map(s=>s.trim().toUpperCase()).filter(Boolean):prev?.[1];
  const year=parseInt(r.date_inscribed)||prev?.[3],cat=CATS[String(r.category).toLowerCase()]??prev?.[2];
  const region=Math.max(REGIONS.indexOf(String(r.region).split(',')[0].trim()),0);
  const danger=/^(true|1|yes|y)$/i.test(String(r.danger))?1:0;
  let x=prev?.[5],y=prev?.[6];
  if(!prev&&r.coordinates){const l=r.coordinates.lon*Math.PI/180,p=r.coordinates.lat*Math.PI/180;x=+(W/2+l*S).toFixed(1);y=+(-1.25*Math.log(Math.tan(Math.PI/4+.4*p))*S-top).toFixed(1)}
  if(x==null||cat==null||!year||!iso?.length){console.warn('skipped',id);continue}
  if(!prev)added.push(id);
  out.push([id,iso,cat,year,prev?prev[4]:region,x,y,danger])}
if(out.length<1000)throw new Error('Too few valid sites: '+out.length);
out.sort((a,b)=>a[0]-b[0]);
const keep=new Set(out.map(s=>s[0]));
for(const l in names)for(const k of Object.keys(names[l]))if(!keep.has(+k))delete names[l][k];
fs.writeFileSync('data/sites.json',JSON.stringify(out));
for(const l in names)fs.writeFileSync(`data/names/${l}.json`,JSON.stringify(names[l]));
fs.writeFileSync('data/updated.txt',new Date().toISOString().slice(0,10)+'\n');
console.log('sites',out.length,'added',added,'removed',[...old.keys()].filter(k=>!keep.has(k)));
