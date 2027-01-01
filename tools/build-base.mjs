// One-off: builds data/sites.json, data/names/*.json and data/map.js from the starter dataset.
// Usage: node build-base.mjs <folder with pkg1, atlas, zh*.txt, countries.json>  (deps: d3-geo topojson-client world-countries)
import fs from 'fs';import {createRequire} from 'module';
import {geoProjection,geoPath,geoCentroid,geoArea} from 'd3-geo';import {merge,mesh,feature} from 'topojson-client';
const require=createRequire(process.cwd()+'/x.js');const WC=require('world-countries');
const IN=process.argv[2],OUT=process.argv[3];
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const R=read(IN+'/pkg1/package/data/data.json').features,T=read(IN+'/atlas/package/countries-50m.json');
const zh={};for(const n of [1,2,3])for(const l of fs.readFileSync(`${IN}/zh${n}.txt`,'utf8').split('\n')){if(!l.trim())continue;const i=l.indexOf('|');zh[l.slice(0,i)]=l.slice(i+1).trim()}
const W=3600,S=W/(2*Math.PI);
const proj=geoProjection((l,p)=>[l,1.25*Math.log(Math.tan(Math.PI/4+.4*p))]).scale(S).translate([W/2,0]).precision(.3);
const Y=lat=>proj([0,lat])[1],top=Y(84),H=Y(-60)-top;
const rd=v=>Math.round(v*10),f=v=>(v/10).toFixed(1).replace(/\.0$/,'').replace(/^(-?)0\./,'$1.');
const ctx=()=>{let s='',px=0,py=0;return{moveTo(x,y){px=rd(x);py=rd(y-top);s+=`M${f(px)} ${f(py)}`},lineTo(x,y){const a=rd(x),b=rd(y-top),dx=a-px,dy=b-py;if(Math.abs(dx)+Math.abs(dy)<2)return;s+=`l${f(dx)} ${f(dy)}`;px=a;py=b},closePath(){s+='z'},beginPath(){},arc(){},get s(){return s}}};
const G=T.objects.countries.geometries,keep=G.filter(g=>g.properties.name!=='Antarctica');
const a=ctx();geoPath(proj,a)(merge(T,keep));const b=ctx();geoPath(proj,b)(mesh(T,{type:'GeometryCollection',geometries:keep},(p,q)=>p!==q));
const iso={};for(const c of WC){iso[c.name.common]=c.cca2;iso[c.name.official]=c.cca2}
Object.assign(iso,{'Bolivia (Plurinational State of)':'BO','Bosnia and Herz.':'BA','Cabo Verde':'CV','Central African Rep.':'CF','Congo':'CG','Dem. Rep. Congo':'CD','Democratic Republic of the Congo':'CD',"Côte d'Ivoire":'CI',"Democratic People's Republic of Korea":'KP','North Korea':'KP','Republic of Korea':'KR','South Korea':'KR','Dominican Rep.':'DO','Czechia':'CZ','Holy See':'VA','Vatican':'VA','Iran (Islamic Republic of)':'IR',"Lao People's Democratic Republic":'LA','Laos':'LA','Micronesia (Federated States of)':'FM','Netherlands (Kingdom of the)':'NL','Netherlands':'NL','Macedonia':'MK','North Macedonia':'MK','Republic of Moldova':'MD','Russian Federation':'RU','Russia':'RU','Sao Tome and Principe':'ST','São Tomé and Principe':'ST','Marshall Is.':'MH','Solomon Is.':'SB','S. Sudan':'SS','State of Palestine':'PS','Palestine':'PS','Syrian Arab Republic':'SY','Syria':'SY','Türkiye':'TR','Turkey':'TR','United Kingdom of Great Britain and Northern Ireland':'GB','United Kingdom':'GB','United Republic of Tanzania':'TZ','Tanzania':'TZ','United States of America':'US','Venezuela (Bolivarian Republic of)':'VE','Viet Nam':'VN','Vietnam':'VN','Antigua and Barb.':'AG','St. Kitts and Nevis':'KN','Eq. Guinea':'GQ','Jerusalem (Site proposed by Jordan)':'XJ'});
const regions=['Asia and the Pacific','Europe and North America','Latin America and the Caribbean','Africa','Arab States'],cat={cultural:0,natural:1,mixed:2};
const sites=[],en={},zhOut={};
for(const x of R){const p=x.properties,[lng,lat]=x.geometry.coordinates,[px,py]=proj([lng,lat]);
  const cs=p.country.split(',').map(c=>{const k=iso[c.trim()];if(!k)throw 'no iso '+c;return k});
  sites.push([+p.id,cs,cat[p.category],p.year,regions.indexOf(p.region.split(',')[0]),+px.toFixed(1),+(py-top).toFixed(1),p.danger?1:0]);
  en[p.id]=[p.name];zhOut[p.id]=[zh[p.id]]}
const labels=[];const used=new Set(sites.flatMap(s=>s[1]));
for(const g of G){const k=iso[g.properties.name];if(!k||!used.has(k))continue;const fe=feature(T,g),polys=fe.geometry.type==='Polygon'?[fe.geometry.coordinates]:fe.geometry.coordinates;let best,ba=-1,tot=0;
  for(const c of polys){const ar=geoArea({type:'Polygon',coordinates:c});tot+=ar;if(ar>ba){ba=ar;best=c}}
  const [x,y]=proj(geoCentroid({type:'Polygon',coordinates:best}));labels.push([k,Math.round(x),Math.round(y-top),+tot.toFixed(4)])}
labels.sort((p,q)=>q[3]-p[3]);
fs.writeFileSync(OUT+'/data/sites.json',JSON.stringify(sites));
fs.writeFileSync(OUT+'/data/names/en.json',JSON.stringify(en));fs.writeFileSync(OUT+'/data/names/zh.json',JSON.stringify(zhOut));
fs.writeFileSync(OUT+'/data/map.js','window.WHS_MAP='+JSON.stringify({W,H:+H.toFixed(1),top:+top.toFixed(3),grat:[-60,-30,0,30,60].map(l=>+(Y(l)-top).toFixed(1)),labels,land:a.s,border:b.s}));
console.log('sites',sites.length,'labels',labels.length,'top',top,'H',H);
