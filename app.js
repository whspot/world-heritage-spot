(async()=>{
'use strict';
const CFG=window.WHS_CONFIG||{},I18N=window.WHS_I18N,LANGS=window.WHS_LANGS,MAP=window.WHS_MAP;
const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* language */
const pick=()=>{const s=store.get('whs-lang');if(s&&LANGS[s])return s;for(const l of navigator.languages||[]){const x=l.toLowerCase();if(/^zh-(hant|tw|hk|mo)/.test(x))return 'zh-Hant';const b=x.slice(0,2);if(LANGS[b])return b}return 'en'};
let lang=pick(),names={},namesEn={},dn=null;
const t=(k,v)=>{let s=I18N[lang][k]??I18N.en[k]??k;if(v)for(const a in v)s=s.replace('{'+a+'}',v[a]);return s};
const cname=c=>{if(c==='XJ')return({zh:'耶路撒冷','zh-Hant':'耶路撒冷',ja:'エルサレム',fr:'Jérusalem',es:'Jerusalén',ru:'Иерусалим',ar:'القدس'})[lang]||'Jerusalem';try{return dn.of(c)||c}catch(e){return c}};
const sname=s=>(names[s.id]&&names[s.id][0])||(namesEn[s.id]&&namesEn[s.id][0])||'#'+s.id;
const sdesc=s=>(names[s.id]&&names[s.id][1])||(namesEn[s.id]&&namesEn[s.id][1])||'';
const short=s=>sname(s).split(/[：:（(，,]/)[0];
const getJSON=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
const S=(await getJSON('/data/sites.json')).map(a=>({id:a[0],c:a[1],cat:a[2],year:a[3],region:a[4],x:a[5],y:a[6],danger:!!a[7]}));
const byId=new Map(S.map(s=>[s.id,s]));
namesEn=await getJSON('/data/names/en.json');
async function setLang(l){lang=l;store.set('whs-lang',l);names=l==='en'?namesEn:await getJSON(`/data/names/${l}.json`).catch(()=>({}));
  dn=new Intl.DisplayNames([l],{type:'region'});
  document.documentElement.lang=l==='zh'?'zh-Hans':l;document.documentElement.dir=l==='ar'?'rtl':'ltr';
  const dnEn=new Intl.DisplayNames(['en'],{type:'region'}),enc=c=>{try{return dnEn.of(c)}catch(e){return ''}};S.forEach(s=>{s.key=(sname(s)+' '+((namesEn[s.id]||[])[0]||'')+' '+s.c.map(c=>cname(c)+' '+enc(c)).join(' ')).toLowerCase()});
  document.querySelectorAll('[data-t]').forEach(e=>{e.textContent=t(e.dataset.t)});
  $('sub').textContent=t('tagline');$('zin').title=$('zin').ariaLabel=t('zoomIn');$('zout').title=$('zout').ariaLabel=t('zoomOut');$('zhome').title=$('zhome').ariaLabel=t('zoomHome');if($('zbig'))bigLabel();
  $('map').setAttribute('aria-label',t('mapLabel'));$('q').placeholder=t('searchPh');$('q').setAttribute('aria-label',t('searchPh'));
  $('region').innerHTML=`<option value="-1">${t('allRegions')}</option>`+[0,1,2,3,4].map(i=>`<option value="${i}">${t('r'+i)}</option>`).join('');
  const cs=[...new Set(S.flatMap(s=>s.c))].map(c=>[c,cname(c)]).sort((a,b)=>a[1].localeCompare(b[1],l));
  $('country').innerHTML=`<option value="">${t('allCountries')}</option>`+cs.map(([c,n])=>`<option value="${c}">${esc(n)}</option>`).join('');
  $('region').value=F.region;$('country').value=F.country;
}

/* data layer: Supabase when configured, otherwise a local demo */
const live=!!(CFG.supabaseUrl&&CFG.supabaseAnonKey&&window.supabase);
const sb=live?window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,{auth:{persistSession:true,detectSessionInUrl:true}}):null;
const uid=()=>Math.random().toString(36).slice(2)+Date.now().toString(36);
const demo={load(){return store.get('whs-demo',{visits:[],wishes:[],profile:{handle:'traveler-demo',display_name:'',is_public:false,date_precision:'month',delay_days:0,show_notes:false}})},save(d){store.set('whs-demo',d)}};
const api={
  async session(){if(!live)return{demo:true};const{data}=await sb.auth.getSession();return data.session},
  signIn(){if(!live)return setNotice(t('demoLogin'));sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/'}})},
  async signOut(){await sb.auth.signOut();location.href='/'},
  async mine(){if(!live)return demo.load();
    const[p,v,w]=await Promise.all([sb.from('profiles').select('handle,display_name,is_public,date_precision,delay_days,show_notes').single(),sb.from('visits').select('id,site_id,visited_on,note,country,is_private').limit(5000),sb.from('wishes').select('site_id').limit(5000)]);
    if(p.error||v.error||w.error)throw p.error||v.error||w.error;return{profile:p.data,visits:v.data,wishes:w.data.map(x=>x.site_id)}},
  async addVisits(rows){if(!live){const d=demo.load(),out=rows.map(r=>({id:uid(),note:'',country:null,is_private:false,...r}));d.visits.push(...out);demo.save(d);return out}
    const{data,error}=await sb.from('visits').insert(rows).select('id,site_id,visited_on,note,country,is_private');if(error)throw error;return data},
  async updateVisit(id,patch){if(!live){const d=demo.load();Object.assign(d.visits.find(v=>v.id===id),patch);demo.save(d);return}
    const{error}=await sb.from('visits').update(patch).eq('id',id);if(error)throw error},
  async delVisit(id){if(!live){const d=demo.load();d.visits=d.visits.filter(v=>v.id!==id);demo.save(d);return}
    const{error}=await sb.from('visits').delete().eq('id',id);if(error)throw error},
  async setWish(site,on){if(!live){const d=demo.load();d.wishes=d.wishes.filter(x=>x!==site);if(on)d.wishes.push(site);demo.save(d);return}
    const{error}=on?await sb.from('wishes').insert({site_id:site}):await sb.from('wishes').delete().eq('site_id',site);if(error)throw error},
  async saveProfile(p){if(!live){const d=demo.load();Object.assign(d.profile,p);demo.save(d);return}
    const u=(await sb.auth.getUser()).data.user;const{error}=await sb.from('profiles').update(p).eq('id',u.id);if(error)throw error},
  async publicPage(h){if(!live){const d=demo.load();if(h!==d.profile.handle||!d.profile.is_public)return null;return{handle:h,display_name:d.profile.display_name,visits:d.visits.filter(v=>!v.is_private).map(v=>({s:v.site_id,d:v.visited_on,n:'',c:v.country}))}}
    const{data,error}=await sb.rpc('public_profile',{p_handle:h});if(error)throw error;return data},
  async deleteAccount(){if(!live){store.set('whs-demo',null);localStorage.removeItem('whs-demo');return}
    const{error}=await sb.rpc('delete_account');if(error)throw error;await sb.auth.signOut()}
};

/* state */
const pub=(location.pathname.match(/^\/u\/([^/]+)/)||[])[1];
const F={q:'',status:'all',cat:-1,region:-1,country:''};
let session=null,profile=null,visits=new Map(),wishes=new Set(),canWrite=false,owner=null;
let tab='log',backTo='log',sel=null,filtered=S.slice(),listCap=150,batch=null,editing=null,confirmId=null,showDates=store.get('whs-dates',true);
$('showDates').checked=showDates;
const setNotice=m=>{$('notice').hidden=!m;$('notice').textContent=m||''};
const latest=vs=>vs.reduce((a,v)=>v.d>a?v.d:a,'');
const fmtShort=d=>d.split('-').slice(0,2).map((v,i)=>i?+v:v).join('.');
function fmt(d){const[y,m,dd]=d.split('-').map(Number),o={year:'numeric'};if(m)o.month='long';if(dd)o.day='numeric';return new Intl.DateTimeFormat(lang,{...o,timeZone:'UTC'}).format(Date.UTC(y,(m||1)-1,dd||1))}
function setVisits(list){visits=new Map();for(const v of list){if(!byId.has(v.s))continue;if(!visits.has(v.s))visits.set(v.s,[]);visits.get(v.s).push(v)}}
const fromRow=r=>({id:r.id,s:r.site_id,d:r.visited_on,n:r.note||'',c:r.country||null,p:!!r.is_private});
function statCountries(){const c=new Set();visits.forEach((vs,id)=>{const s=byId.get(id);vs.forEach(v=>{if(s.c.length===1)c.add(s.c[0]);else if(v.c)c.add(v.c)})});return c}

/* map */
const cv=$('map'),ctx=cv.getContext('2d'),wrap=$('mapwrap'),LAND=new Path2D(MAP.land),BORDER=new Path2D(MAP.border),W=MAP.W,H=MAP.H,HOME_X=W*(150+180)/360;
let vw=0,vh=0,dpr=1,k=1,tx=0,ty=0,minK=1,col={},dirty=true,anim=null,hover=null;
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
function readColors(){const c=getComputedStyle(document.documentElement);for(const n of['sea','land','border','grat','seal','bg','fg','muted','halo','cultural','natural','mixed'])col[n]=c.getPropertyValue('--'+n).trim();col.cat=[col.cultural,col.natural,col.mixed];dirty=true}
const maxK=()=>Math.max(8,minK*48),homeK=()=>vw>=700?vw/W:Math.max(vw/W,vh/H);
const shown=()=>tab==='list'?filtered:S;
function clampView(){k=Math.max(minK,Math.min(maxK(),k));const hh=H*k;ty=hh<=vh?(vh-hh)/2:Math.min(0,Math.max(vh-hh,ty));const ww=W*k;tx=((tx%ww)+ww)%ww-ww}
function home(){k=homeK();tx=vw/2-HOME_X*k;ty=0;clampView()}
function resize(){const r=wrap.getBoundingClientRect();if(!r.width||!r.height)return;const first=!vw,cx=vw?(vw/2-tx)/k:0,cy=vh?(vh/2-ty)/k:0;vw=r.width;vh=r.height;dpr=Math.min(devicePixelRatio||1,2);cv.width=Math.round(vw*dpr);cv.height=Math.round(vh*dpr);minK=vw/W;if(first)home();else{k=Math.max(minK,k);tx=vw/2-cx*k;ty=vh/2-cy*k;clampView()}dirty=true}
function wraps(){const ww=W*k,o=[];for(let n=0;n*ww+tx<vw;n++)o.push(n*ww);return o}
function draw(){dirty=false;const z=k/.25,font=getComputedStyle(document.body).fontFamily;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=col.sea;ctx.fillRect(0,0,vw,vh);const ws=wraps();
  ctx.strokeStyle=col.grat;ctx.lineWidth=1;ctx.beginPath();for(const y of MAP.grat){const sy=y*k+ty;ctx.moveTo(0,sy);ctx.lineTo(vw,sy)}for(const o of ws)for(let l=0;l<12;l++){const sx=l*W/12*k+tx+o;ctx.moveTo(sx,0);ctx.lineTo(sx,vh)}ctx.stroke();
  for(const o of ws){ctx.setTransform(dpr*k,0,0,dpr*k,dpr*(tx+o),dpr*ty);ctx.fillStyle=col.land;ctx.fill(LAND);ctx.strokeStyle=col.border;ctx.lineWidth=.7/k;ctx.stroke(BORDER)}
  ctx.setTransform(dpr,0,0,dpr,0,0);const placed=[],fits=(a,b,c,d)=>{for(const r of placed)if(a<r[2]&&c>r[0]&&b<r[3]&&d>r[1])return false;placed.push([a,b,c,d]);return true};
  const r=Math.max(1.5,Math.min(5.5,1.5+Math.log2(Math.max(z,1))*.75)),seen=shown(),done=[],want=[];
  for(let c=0;c<3;c++){ctx.beginPath();ctx.fillStyle=col.cat[c];for(const s of seen){if(s.cat!==c||visits.has(s.id)||wishes.has(s.id))continue;for(const o of ws){const px=s.x*k+tx+o,py=s.y*k+ty;if(px<-8||px>vw+8||py<-8||py>vh+8)continue;ctx.moveTo(px+r,py);ctx.arc(px,py,r,0,6.2832)}}ctx.fill()}
  for(const s of seen){const v=visits.has(s.id),w=!v&&wishes.has(s.id);if(!v&&!w)continue;for(const o of ws){const px=s.x*k+tx+o,py=s.y*k+ty;if(px<-40||px>vw+40||py<-20||py>vh+20)continue;(v?done:want).push([s,px,py])}}
  const q=Math.max(4.5,r+2.2);
  for(const[,px,py]of want){ctx.strokeStyle=col.seal;ctx.lineWidth=2;ctx.strokeRect(px-q+1,py-q+1,q*2-2,q*2-2)}
  for(const[,px,py]of done){ctx.save();ctx.translate(px,py);ctx.rotate(-.08);ctx.fillStyle=col.seal;ctx.fillRect(-q,-q,q*2,q*2);ctx.strokeStyle=col.bg;ctx.lineWidth=1;ctx.strokeRect(-q,-q,q*2,q*2);ctx.restore();placed.push([px-q,py-q,px+q,py+q])}
  const ring=(s,c)=>{for(const o of ws){ctx.beginPath();ctx.arc(s.x*k+tx+o,s.y*k+ty,q+4,0,6.2832);ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke()}};if(sel)ring(sel,col.fg);if(hover&&hover!==sel)ring(hover,col.muted);
  ctx.textBaseline='middle';ctx.textAlign='left';ctx.direction='ltr';
  if(showDates){ctx.font='700 11px '+font;for(const[s,px,py]of done.sort((a,b)=>latest(visits.get(b[0].id)).localeCompare(latest(visits.get(a[0].id))))){const x=fmtShort(latest(visits.get(s.id))),w=ctx.measureText(x).width+8,a=px+q+3,b=py-8;if(!fits(a,b,a+w,b+16))continue;ctx.fillStyle=col.bg;ctx.fillRect(a,b,w,16);ctx.fillStyle=col.seal;ctx.fillText(x,a+4,py+.5)}}
  ctx.direction=document.documentElement.dir;
  if(z>=7){ctx.font='500 12px '+font;ctx.textAlign='center';let n=0;for(const s of seen){if(n>70)break;for(const o of ws){const px=s.x*k+tx+o,py=s.y*k+ty;if(px<0||px>vw||py<0||py>vh)continue;const nm=short(s),x=nm.length>26?nm.slice(0,25)+'…':nm,w=ctx.measureText(x).width,b=py+q+2;if(!fits(px-w/2,b,px+w/2,b+15))continue;n++;ctx.lineWidth=3;ctx.strokeStyle=col.halo;ctx.strokeText(x,px,b+7);ctx.fillStyle=col.fg;ctx.fillText(x,px,b+7)}}}
  ctx.textAlign='center';ctx.font='400 12px '+font;const lim=z<1.6?14:z<3?40:z<6?90:999;let i=0;
  for(const l of MAP.labels){if(i++>=lim)break;const nm=cname(l[0]);for(const o of ws){const px=l[1]*k+tx+o,py=l[2]*k+ty;if(px<-40||px>vw+40||py<-10||py>vh+10)continue;const w=ctx.measureText(nm).width;if(!fits(px-w/2,py-8,px+w/2,py+8))continue;ctx.lineWidth=3;ctx.strokeStyle=col.halo;ctx.strokeText(nm,px,py);ctx.fillStyle=col.muted;ctx.fillText(nm,px,py)}}
}
function loop(){requestAnimationFrame(loop);if(anim)anim();if(dirty&&vw)draw()}
function fly(wx,wy,nk,sx=vw/2,sy=vh/2){let cx=(sx-tx)/k;while(wx-cx>W/2)wx-=W;while(cx-wx>W/2)wx+=W;const t0=performance.now(),k0=k,x0=cx,y0=(sy-ty)/k0,dur=reduce.matches?0:520;
  anim=()=>{const p=dur?Math.min(1,(performance.now()-t0)/dur):1,e=p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;k=k0*Math.pow(nk/k0,e);tx=sx-(x0+(wx-x0)*e)*k;ty=sy-(y0+(wy-y0)*e)*k;clampView();dirty=true;if(p>=1)anim=null}}
function zoomAt(f,px,py,smooth){const nk=Math.max(minK,Math.min(maxK(),k*f)),wx=(px-tx)/k,wy=(py-ty)/k;if(smooth)return fly(wx,wy,nk,px,py);k=nk;tx=px-wx*k;ty=py-wy*k;clampView();dirty=true}
function nearest(px,py,rad){let best=null,bd=rad*rad,cnt=0;const ws=wraps();for(const s of shown())for(const o of ws){const dx=s.x*k+tx+o-px,dy=s.y*k+ty-py,d=dx*dx+dy*dy;if(d<rad*rad)cnt++;if(d<bd){bd=d;best=s}}return{site:best,cnt}}
const pts=new Map();let moved=false,pinch=0;const pos=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,pos(e));moved=false;anim=null;if(pts.size===2){const[a,b]=[...pts.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}cv.classList.add('drag')});
cv.addEventListener('pointermove',e=>{const p=pos(e);if(!pts.has(e.pointerId)){const n=nearest(p[0],p[1],12).site;if(n!==hover){hover=n;dirty=true;cv.classList.toggle('hit',!!n)}const tip=$('tip');if(n&&e.pointerType==='mouse'){tip.hidden=false;const v=visits.get(n.id);tip.textContent=sname(n)+(v?' · '+fmt(latest(v)):'');tip.style.left=Math.min(p[0]+12,vw-tip.offsetWidth-6)+'px';tip.style.top=Math.max(p[1]-34,4)+'px'}else tip.hidden=true;return}
  const o=pts.get(e.pointerId);pts.set(e.pointerId,p);if(pts.size===1){const dx=p[0]-o[0],dy=p[1]-o[1];if(Math.abs(dx)+Math.abs(dy)>2)moved=true;tx+=dx;ty+=dy;clampView();dirty=true}else if(pts.size===2){moved=true;const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoomAt(d/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=d}});
const up=e=>{const was=pts.has(e.pointerId);pts.delete(e.pointerId);if(!pts.size)cv.classList.remove('drag');if(!was||moved||e.type==='pointercancel')return;const p=pos(e),touch=e.pointerType!=='mouse',{site,cnt}=nearest(p[0],p[1],touch?16:12);if(!site)return;if(touch&&cnt>1&&k/.25<7)return zoomAt(2.6,p[0],p[1],true);openSite(site,false)};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',()=>{$('tip').hidden=true;if(hover){hover=null;dirty=true}});
cv.addEventListener('wheel',e=>{e.preventDefault();anim=null;const p=pos(e);zoomAt(Math.exp(-e.deltaY*(e.ctrlKey?.01:.0022)),p[0],p[1])},{passive:false});
cv.addEventListener('dblclick',e=>{const p=pos(e);zoomAt(2.2,p[0],p[1],true)});
$('zin').onclick=()=>zoomAt(1.9,vw/2,vh/2,true);$('zout').onclick=()=>zoomAt(1/1.9,vw/2,vh/2,true);$('zhome').onclick=()=>fly(HOME_X,H/2,homeK());
function bigLabel(){const on=$('app').classList.contains('bigmap');$('zbig').textContent=on?'⤡':'⤢';$('zbig').title=$('zbig').ariaLabel=t(on?'smallMap':'bigMap');$('zbig').setAttribute('aria-pressed',on)}
$('zbig').onclick=()=>{$('app').classList.toggle('bigmap');bigLabel()};
$('showDates').onchange=e=>{showDates=e.target.checked;store.set('whs-dates',showDates);dirty=true};
new ResizeObserver(resize).observe(wrap);matchMedia('(prefers-color-scheme:dark)').addEventListener('change',readColors);

/* panels */
const VIEWS={log:'vLog',list:'vList',wish:'vWish',me:'vMe',share:'vShare',detail:'vDetail'};
function setTab(x){tab=x;dirty=true;for(const k2 in VIEWS)$(VIEWS[k2]).hidden=k2!==x;$('app').classList.toggle('focus',['detail','share','me'].includes(x));renderTabs()}
function renderTabs(){const items=pub?[['log','tabLog'],['list','tabList']]:[['log','tabLog'],['list','tabList'],['wish','tabWish'],['me','tabMe']];
  $('tabs').innerHTML=items.map(([k2,l])=>`<button role="tab" data-tab="${k2}" aria-selected="${tab===k2}">${t(l)}</button>`).join('')}
$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;sel=null;setTab(b.dataset.tab);if(b.dataset.tab==='me')renderMe()};
function renderStats(){const n=visits.size,c=[0,0,0];visits.forEach((v,id)=>c[byId.get(id).cat]++);$('nDone').textContent=n;$('nAll').textContent=S.length;$('barFill').style.width=(n/S.length*100).toFixed(2)+'%';
  $('stats').textContent=[t('pct',{n:(n/S.length*100).toFixed(1)}),t('countriesN',{n:statCountries().size}),`${t('cultural')} ${c[0]}, ${t('natural')} ${c[1]}, ${t('mixed')} ${c[2]}`].join(' · ')}
function renderLog(){const rows=[];visits.forEach((vs,id)=>vs.forEach(v=>rows.push({s:byId.get(id),v})));rows.sort((a,b)=>b.v.d.localeCompare(a.v.d));
  if(!rows.length){$('log').innerHTML=`<div class="empty"><b>${t('emptyLogT')}</b>${pub?t('emptyPub'):t('emptyLog')}${!pub&&!canWrite?`<br><br><button class="press" data-signin="1">${t('signIn')}</button>`:''}</div>`;return}
  const cnt={};rows.forEach(r=>{const y=r.v.d.slice(0,4);cnt[y]=(cnt[y]||0)+1});let h='',yr=null;
  for(const{s,v}of rows){const y=v.d.slice(0,4);if(y!==yr){yr=y;h+=`<div class="yr">${y}<span>${t('visitsYear',{n:cnt[y]})}</span></div>`}
    h+=`<button class="row" data-id="${s.id}"><i class="done"></i><span class="n">${esc(sname(s))}</span><span class="d">${fmtShort(v.d)}</span><span class="m">${esc(v.c?cname(v.c):cname(s.c[0]))}${v.n?' · '+esc(v.n):''}</span></button>`}
  $('log').innerHTML=h}
function renderWish(){const rows=[...wishes].map(i=>byId.get(i)).filter(Boolean);$('wishes').innerHTML=rows.length?rows.map(s=>`<button class="row" data-id="${s.id}"><i class="want"></i><span class="n">${esc(sname(s))}</span><span class="d"></span><span class="m">${esc(s.c.slice(0,3).map(cname).join(', '))}</span></button>`).join(''):`<div class="empty"><b>${t('emptyWishT')}</b>${t('emptyWish')}</div>`}
function applyFilter(){const q=F.q.trim().toLowerCase();filtered=S.filter(s=>(!q||s.key.includes(q))&&(F.cat<0||s.cat===F.cat)&&(F.region<0||s.region===F.region)&&(!F.country||s.c.includes(F.country))&&(F.status==='all'||(F.status==='done'&&visits.has(s.id))||(F.status==='todo'&&!visits.has(s.id))));listCap=150;renderList();dirty=true}
function renderList(){const rows=filtered.slice().sort((a,b)=>(visits.has(b.id)-visits.has(a.id))||cname(a.c[0]).localeCompare(cname(b.c[0]),lang)||a.year-b.year);$('hits').textContent=t('nSites',{n:filtered.length});
  let h=rows.slice(0,listCap).map(s=>{const v=visits.get(s.id),m=`${esc(s.c.slice(0,3).map(cname).join(', '))}${s.c.length>3?' …':''} · ${s.year}${s.danger?' · '+t('danger'):''}`;
    if(batch)return `<label class="row"><input type="checkbox" data-pick="${s.id}" ${batch.has(s.id)?'checked':''}><span class="n">${esc(sname(s))}</span><span class="d">${v?fmtShort(latest(v)):''}</span><span class="m">${m}</span></label>`;
    return `<button class="row" data-id="${s.id}"><i class="${v?'done':'c'+s.cat}"></i><span class="n">${esc(sname(s))}</span><span class="d">${v?fmtShort(latest(v)):''}</span><span class="m">${m}</span></button>`}).join('');
  if(!rows.length)h=`<div class="empty"><b>${t('noResT')}</b>${t('noRes')}</div>`;if(rows.length>listCap)h+=`<button class="more" id="more">${t('more',{n:Math.min(150,rows.length-listCap)})}</button>`;
  h+=`<div class="foot">${esc(t('sources'))}</div>`;$('list').innerHTML=h;const m=$('more');if(m)m.onclick=()=>{listCap+=150;renderList()}}
function renderChips(){const o=[['status','all',t('all')],['status','todo',t('todo')],['status','done',t('visited')],['cat',0,t('cultural')],['cat',1,t('natural')],['cat',2,t('mixed')]];$('chips').innerHTML=o.map(([a,v,l])=>`<button class="chip" data-k="${a}" data-v="${v}" aria-pressed="${F[a]===v}">${l}</button>`).join('')}
$('chips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;const a=b.dataset.k,v=a==='cat'?+b.dataset.v:b.dataset.v;F[a]=a==='cat'&&F.cat===v?-1:v;renderChips();applyFilter()};
$('region').onchange=e=>{F.region=+e.target.value;applyFilter()};$('country').onchange=e=>{F.country=e.target.value;applyFilter()};$('q').oninput=e=>{F.q=e.target.value;applyFilter()};
function renderBatch(){const on=!!batch;$('batchRow').hidden=!canWrite;$('batchToggle').textContent=on?t('batchExit'):t('batch');$('batchHint').hidden=!on;$('batchHint').textContent=t('batchHint');$('batchBar').hidden=!on;if(on){$('batchGo').textContent=t('batchGo',{n:batch.size});$('batchGo').disabled=!batch.size}}
$('batchToggle').onclick=()=>{batch=batch?null:new Set();const y=new Date().getFullYear();let o='';for(let i=y;i>=1950;i--)o+=`<option>${i}</option>`;$('batchYear').innerHTML=o;$('batchYear').setAttribute('aria-label',t('year'));renderBatch();renderList()};
$('list').addEventListener('change',e=>{const id=e.target.dataset.pick;if(!id)return;if(e.target.checked)batch.add(+id);else batch.delete(+id);renderBatch()});
$('batchGo').onclick=async()=>{const y=$('batchYear').value,rows=[...batch].slice(0,300).map(s=>({site_id:s,visited_on:y}));$('batchGo').disabled=true;try{const out=await api.addVisits(rows);out.map(fromRow).forEach(v=>{if(!visits.has(v.s))visits.set(v.s,[]);visits.get(v.s).push(v)});const n=out.length;batch=null;renderAll();setNotice(t('batchDone',{n}));setTimeout(()=>setNotice(modeNote()),3500)}catch(e){setNotice(t('saveFail'));renderBatch()}};
document.addEventListener('click',e=>{if(e.target.closest('[data-signin]'))return api.signIn();const r=e.target.closest('button.row[data-id]');if(r)openSite(byId.get(+r.dataset.id),true)});
function openSite(s,zoom){if(tab!=='detail')backTo=tab;sel=s;editing=confirmId=null;setTab('detail');renderDetail();$('vDetail').scrollTop=0;if(zoom)fly(s.x,s.y,Math.max(k,1.3))}
function dateFields(val){const now=new Date(),[y,m,d]=(val||'').split('-'),Y=y?+y:now.getFullYear(),Mo=val?(+m||0):now.getMonth()+1,D=val?(+d||0):now.getDate();let ys='';for(let i=now.getFullYear();i>=1950;i--)ys+=`<option${i===Y?' selected':''}>${i}</option>`;const mf=new Intl.DateTimeFormat(lang,{month:'short',timeZone:'UTC'});let ms=`<option value="0">${t('unknown')}</option>`;for(let i=1;i<=12;i++)ms+=`<option value="${i}"${i===Mo?' selected':''}>${esc(mf.format(Date.UTC(2024,i-1,1)))}</option>`;let ds=`<option value="0">${t('unknown')}</option>`;for(let i=1;i<=31;i++)ds+=`<option value="${i}"${i===D?' selected':''}>${i}</option>`;
  return `<div class="dates"><label class="f">${t('year')}<select id="fy">${ys}</select></label><label class="f">${t('month')}<select id="fm">${ms}</select></label><label class="f">${t('day')}<select id="fd">${ds}</select></label></div>`}
function renderDetail(){const s=sel;if(!s)return;const vs=(visits.get(s.id)||[]).slice().sort((a,b)=>b.d.localeCompare(a.d)),desc=sdesc(s),en=(namesEn[s.id]||[])[0],nm=sname(s),ul=lang==='zh-Hant'?'zh':['en','fr','es','ar','ru','zh'].includes(lang)?lang:'en';
  const stamp=d=>{const[y,m,dd]=d.split('-');return `<div class="stamp" aria-hidden="true"><div>${y}<b>${m?(+m)+(dd?'/'+(+dd):''):'✓'}</b></div></div>`};
  let h=`<div class="block"><button class="back" id="back">${document.documentElement.dir==='rtl'?'→':'←'} ${t('back')}</button><div><h2>${esc(nm)}</h2>${en&&en!==nm?`<div class="en" dir="ltr">${esc(en)}</div>`:''}</div>
  <div class="meta"><span class="tag"><i class="c${s.cat}"></i>${t(['culturalLong','naturalLong','mixedLong'][s.cat])}</span><span>${esc(s.c.map(cname).join(', '))}</span><span>${t('inscribed',{n:s.year})}</span>${s.danger?`<span class="danger">${t('danger')}</span>`:''}</div>
`;
  const tail=`<div class="acts">${!pub&&canWrite?`<button class="wishb" id="wishb" aria-pressed="${wishes.has(s.id)}">${wishes.has(s.id)?t('inWish'):t('addWish')}</button>`:''}<a class="src" href="https://whc.unesco.org/${ul}/list/${s.id}" target="_blank" rel="noopener">${t('unesco')} ↗</a></div>${desc?`<details class="about"><summary>${t('about')}</summary><p class="desc">${esc(desc)}</p></details>`:''}`;
  if(vs.length)h+='<div class="vlist">'+vs.map(v=>`<div class="visit">${stamp(v.d)}<span class="vd">${esc(fmt(v.d))}${v.c?' · '+esc(cname(v.c)):''}</span>${canWrite?`<span><button class="lnk" data-edit="${v.id}">${t('edit')}</button> <button class="lnk" data-del="${v.id}">${t('del')}</button></span>`:'<span></span>'}<div class="vn">${esc(v.n)}</div>${confirmId===v.id?`<div class="confirm">${t('delQ')}<button class="lnk bad" data-yes="${v.id}">${t('delYes')}</button><button class="lnk" data-no="1">${t('cancel')}</button></div>`:''}</div>`).join('')+'</div>';
  if(canWrite){const v=editing?vs.find(x=>x.id===editing):null;h+=`<form id="vf"><h3>${v?t('editVisit'):vs.length?t('again'):t('checkIn')}</h3>${dateFields(v?v.d:'')}`;if(s.c.length>1)h+=`<label class="f">${t('whichCountry')}<select id="fc"><option value="">${t('unspecified')}</option>${s.c.map(c=>`<option value="${c}"${v&&v.c===c?' selected':''}>${esc(cname(c))}</option>`).join('')}</select></label>`;
    h+=`<label class="f">${t('note')}<textarea id="fn" maxlength="300" placeholder="${esc(t('notePh'))}">${v?esc(v.n):''}</textarea></label><label class="c"><input type="checkbox" id="fp"${v&&v.p?' checked':''}><span>${t('privateVisit')}</span></label><button class="press" id="fgo" type="submit">${v?t('saveEdit'):t('press')}</button>${v?`<button class="lnk" type="button" id="fcancel">${t('cancel')}</button>`:''}<div id="ferr" class="err" hidden></div></form>`}
  else if(!pub)h+=`<div class="form"><p class="hintb">${t('loginToUse')}</p><button class="press" id="signin2">${t('signIn')}</button></div>`;
  $('detail').innerHTML=h+tail+'</div>';$('back').onclick=()=>{sel=null;editing=confirmId=null;setTab(backTo)};const f=$('vf');if(f)f.onsubmit=submit;const c=$('fcancel');if(c)c.onclick=()=>{editing=null;renderDetail()};const si=$('signin2');if(si)si.onclick=api.signIn;const wb=$('wishb');if(wb)wb.onclick=toggleWish}
async function toggleWish(){const id=sel.id,on=!wishes.has(id);try{await api.setWish(id,on);if(on)wishes.add(id);else wishes.delete(id);renderAll()}catch(e){setNotice(t('saveFail'))}}
$('detail').addEventListener('click',async e=>{const d=e.target.dataset;if(d.edit){editing=d.edit;confirmId=null;renderDetail();$('fy').focus()}else if(d.del){confirmId=d.del;renderDetail()}else if(d.no){confirmId=null;renderDetail()}else if(d.yes){try{await api.delVisit(d.yes);const a=visits.get(sel.id).filter(v=>v.id!==d.yes);if(a.length)visits.set(sel.id,a);else visits.delete(sel.id);confirmId=null;renderAll()}catch(_){setNotice(t('saveFail'))}}});
async function submit(e){e.preventDefault();const y=$('fy').value,m=+$('fm').value,d=+$('fd').value,err=$('ferr');if(m&&d&&new Date(Date.UTC(+y,m-1,d)).getUTCMonth()!==m-1){err.hidden=false;err.textContent=t('noDay');return}
  const date=y+(m?'-'+String(m).padStart(2,'0')+(d?'-'+String(d).padStart(2,'0'):''):''),c=$('fc'),row={visited_on:date,note:$('fn').value.trim(),country:c&&c.value?c.value:null,is_private:$('fp').checked};$('fgo').disabled=true;
  try{if(editing){await api.updateVisit(editing,row);const v=visits.get(sel.id).find(x=>x.id===editing);Object.assign(v,{d:date,n:row.note,c:row.country,p:row.is_private});editing=null}
    else{const[o]=await api.addVisits([{site_id:sel.id,...row}]);const v=fromRow(o);if(!visits.has(v.s))visits.set(v.s,[]);visits.get(v.s).push(v);if(wishes.has(v.s)){wishes.delete(v.s);api.setWish(v.s,false).catch(()=>{})}}
    renderAll()}catch(_){err.hidden=false;err.textContent=t('saveFail');$('fgo').disabled=false}}

/* my page */
function renderMe(){if(!canWrite){$('me').innerHTML=`<div class="block"><p class="hintb">${t('loginToUse')}</p><button class="press" id="signin">${t('signIn')}</button>${privacy()}</div>`;$('signin').onclick=api.signIn;return}
  const p=profile,sel2=(v,c)=>v===c?' selected':'',url=location.origin+'/u/'+p.handle;
  $('me').innerHTML=`<div class="block"><h2>${t('settings')}</h2><form id="pf" style="border:0;padding:0">
  <label class="f">${t('handle')}<input id="ph" value="${esc(p.handle)}" maxlength="24" dir="ltr" autocapitalize="none" spellcheck="false"></label><p class="hintb">${t('handleHint')}</p>
  <label class="f">${t('displayName')}<input id="pn" value="${esc(p.display_name||'')}" maxlength="40"></label>
  <label class="c"><input type="checkbox" id="pp"${p.is_public?' checked':''}><span>${t('publicPage')}<br><small class="hintb">${t('publicHint')}</small></span></label>
  <label class="f">${t('precision')}<select id="pd"><option value="day"${sel2(p.date_precision,'day')}>${t('pDay')}</option><option value="month"${sel2(p.date_precision,'month')}>${t('pMonth')}</option><option value="year"${sel2(p.date_precision,'year')}>${t('pYear')}</option></select></label>
  <label class="f">${t('delay')}<select id="pl">${[0,7,30,90].map(n=>`<option value="${n}"${sel2(p.delay_days,n)}>${n?t('delayN',{n}):t('delay0')}</option>`).join('')}</select></label>
  <label class="c"><input type="checkbox" id="ps"${p.show_notes?' checked':''}><span>${t('showNotes')}</span></label>
  <button class="press" type="submit">${t('save')}</button><div id="pmsg" hidden></div></form>
  ${p.is_public?`<div class="linkbox" dir="ltr">${esc(url)}</div>`:''}
  <div class="form"><button class="ghost" id="exp">${t('exportData')}</button><label class="ghost" style="text-align:center;cursor:pointer">${t('importData')}<input type="file" id="imp" accept=".json,application/json" hidden></label><div id="impMsg" hidden></div>${live?`<button class="ghost" id="out">${t('signOut')}</button>`:''}<button class="lnk bad" id="del">${t('deleteAcc')}</button><div id="delBox" hidden></div></div>${privacy()}</div>`;
  $('pf').onsubmit=saveMe;$('exp').onclick=exportData;$('imp').onchange=importData;const o=$('out');if(o)o.onclick=api.signOut;
  $('del').onclick=()=>{const b=$('delBox');b.hidden=false;b.innerHTML=`<label class="f">${t('deleteQ')}<input id="delIn" dir="ltr" autocapitalize="none"></label><button class="press" id="delGo" disabled style="margin-top:8px">${t('deleteGo')}</button>`;$('delIn').oninput=e=>{$('delGo').disabled=e.target.value!==profile.handle};$('delGo').onclick=async()=>{try{await api.deleteAccount();location.href='/'}catch(_){setNotice(t('saveFail'))}}}}
const privacy=()=>`<div class="form"><h3>${t('privacy')}</h3><ul class="pv">${t('pv').map(x=>`<li>${esc(x)}</li>`).join('')}</ul><a class="src" href="/privacy">${t('privacy')} ↗</a></div>`;
async function saveMe(e){e.preventDefault();const h=$('ph').value.trim().toLowerCase(),msg=$('pmsg');msg.hidden=false;if(!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(h)){msg.className='err';msg.textContent=t('handleBad');return}
  const p={handle:h,display_name:$('pn').value.trim()||null,is_public:$('pp').checked,date_precision:$('pd').value,delay_days:+$('pl').value,show_notes:$('ps').checked};
  try{await api.saveProfile(p);Object.assign(profile,p);renderMe();const m=$('pmsg');m.hidden=false;m.className='ok';m.textContent=t('saved')}catch(er){msg.className='err';msg.textContent=er&&er.code==='23505'?t('handleTaken'):t('saveFail')}}
async function importData(e){const f=e.target.files[0],msg=$('impMsg');e.target.value='';if(!f)return;msg.hidden=false;msg.className='hintb';
  let d;try{d=JSON.parse(await f.text())}catch(_){msg.className='err';msg.textContent=t('importBad');return}
  const re=/^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$/,have=new Set([...visits.values()].flat().map(v=>v.s+'|'+v.d));
  const rows=(Array.isArray(d&&d.visits)?d.visits:[]).map(v=>({site_id:+v.site_id,visited_on:String(v.date||''),note:String(v.note||'').slice(0,300),country:v.country&&/^[A-Z]{2}$/.test(v.country)?v.country:null,is_private:!!v.private})).filter(r=>byId.has(r.site_id)&&re.test(r.visited_on)&&!have.has(r.site_id+'|'+r.visited_on));
  const ws=(Array.isArray(d&&d.wishes)?d.wishes:[]).map(Number).filter(i=>byId.has(i)&&!wishes.has(i));
  if(!rows.length&&!ws.length){msg.textContent=t('importNone');return}
  try{for(let i=0;i<rows.length;i+=300){const out=await api.addVisits(rows.slice(i,i+300));out.map(fromRow).forEach(v=>{if(!visits.has(v.s))visits.set(v.s,[]);visits.get(v.s).push(v)})}
    for(const w of ws){await api.setWish(w,true);wishes.add(w)}
    renderAll();const m=$('impMsg');if(m){m.hidden=false;m.className='ok';m.textContent=t('importDone',{n:rows.length})}}
  catch(_){renderAll();const m=$('impMsg');if(m){m.hidden=false;m.className='err';m.textContent=t('saveFail')}}}
function exportData(){const data={exported:new Date().toISOString(),profile,wishes:[...wishes],visits:[...visits.values()].flat().map(v=>({site_id:v.s,site:(namesEn[v.s]||[])[0],date:v.d,note:v.n,country:v.c,private:v.p}))},a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='world-heritage-spot.json';a.click();URL.revokeObjectURL(a.href)}

/* share */
const who=()=>pub?(owner.display_name||owner.handle):(profile&&(profile.display_name||profile.handle))||'';
function card(){const c=document.createElement('canvas'),w=1080,h=1350;c.width=w;c.height=h;const g=c.getContext('2d'),sea='#102130',land='#2b3e4b',seal='#ec5a4e',ink='#f2f4f1',mut='#a9b7be',fam=getComputedStyle(document.body).fontFamily;
  g.fillStyle=sea;g.fillRect(0,0,w,h);const sc=w/W,offX=w/2-HOME_X*sc,top=420;g.save();g.beginPath();g.rect(0,top,w,H*sc+40);g.clip();
  for(const o of [0,W*sc,-W*sc]){g.setTransform(sc,0,0,sc,offX+o,top+20);g.fillStyle=land;g.fill(LAND)}g.restore();g.setTransform(1,0,0,1,0,0);
  visits.forEach((_,id)=>{const s=byId.get(id);let x=s.x*sc+offX;if(x<0)x+=w;if(x>w)x-=w;g.save();g.translate(x,s.y*sc+top+20);g.rotate(-.08);g.fillStyle=seal;g.fillRect(-8,-8,16,16);g.restore()});
  const n=visits.size,cn=statCountries().size;g.direction=document.documentElement.dir;const start=g.direction==='rtl'?w-80:80;g.textAlign=g.direction==='rtl'?'right':'left';g.textBaseline='alphabetic';g.fillStyle=mut;g.font='500 34px '+fam;g.fillText(who(),start,120);
  g.fillStyle=seal;g.font='700 170px '+fam;g.fillText(String(n),start,290);g.fillStyle=ink;g.font='500 38px '+fam;g.fillText(t('cardVisited'),start,350);
  const r=g.direction==='rtl'?400:680;g.fillStyle=seal;g.font='700 110px '+fam;g.fillText(String(cn),r,290);g.fillStyle=ink;g.font='500 30px '+fam;g.fillText(t('cardCountries'),r,350);
  const list=[...visits.entries()].map(([id,v])=>[byId.get(id),latest(v)]).sort((a,b)=>b[1].localeCompare(a[1])).slice(0,3);g.font='400 30px '+fam;let y=1060;for(const[s,d]of list){g.fillStyle=mut;g.fillText(fmtShort(d)+'   '+short(s).slice(0,34),start,y);y+=48}
  g.fillStyle=ink;g.font='700 32px '+fam;g.fillText('World Heritage Spot',start,1285);return c}
function renderShare(){const url=location.origin+'/u/'+(pub?owner.handle:profile?profile.handle:''),isPub=pub||(profile&&profile.is_public),txt=t('shareText',{n:visits.size,c:statCountries().size}),enc=encodeURIComponent,c=card();
  $('share').innerHTML=`<div class="block"><button class="back" id="sback">${document.documentElement.dir==='rtl'?'→':'←'} ${t('back')}</button><h2>${t('shareTitle')}</h2><img class="preview" id="cardImg" alt="${esc(txt)}">${isPub?`<div class="linkbox" dir="ltr">${esc(url)}</div><button class="ghost" id="copy">${t('copyLink')}</button>`:`<p class="hintb">${t('needPublic')}</p>`}<button class="press" id="dl">${t('saveImage')}</button><button class="ghost" id="sys" ${navigator.share?'':'hidden'}>${t('shareSys')}</button>${isPub?`<div class="acts"><a class="src" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${enc(txt)}&url=${enc(url)}">X</a><a class="src" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${enc(url)}">Facebook</a><a class="src" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${enc(url)}">LINE</a><a class="src" target="_blank" rel="noopener" href="https://service.weibo.com/share/share.php?url=${enc(url)}&title=${enc(txt)}">Weibo</a><a class="src" target="_blank" rel="noopener" href="https://wa.me/?text=${enc(txt+' '+url)}">WhatsApp</a></div>`:''}</div>`;
  c.toBlob(b=>{const u=URL.createObjectURL(b);$('cardImg').src=u;$('dl').onclick=()=>{const a=document.createElement('a');a.href=u;a.download='world-heritage-spot.png';a.click()};$('sys').onclick=async()=>{const file=new File([b],'world-heritage-spot.png',{type:'image/png'}),d={title:'World Heritage Spot',text:txt};if(isPub)d.url=url;if(navigator.canShare&&navigator.canShare({files:[file]}))d.files=[file];try{await navigator.share(d)}catch(_){}}});
  $('sback').onclick=()=>setTab(backTo);const cp=$('copy');if(cp)cp.onclick=async e=>{try{await navigator.clipboard.writeText(url);e.target.textContent=t('copied')}catch(_){}}}
$('shareBtn').onclick=()=>{if(tab!=='share'&&tab!=='detail')backTo=tab;sel=null;setTab('share');renderShare()};

function modeNote(){if(pub)return '';return live?'':t('demo')}
function renderHead(){$('brandName').textContent=pub&&owner?t('pageOf',{n:who()}):'World Heritage Spot';$('lgWish').hidden=!!pub;document.title=pub&&owner?t('pageOf',{n:who()})+' · World Heritage Spot':'World Heritage Spot'}
function renderAll(){renderHead();renderStats();renderLog();renderWish();renderChips();renderBatch();if(F.status!=='all'||batch!=null)applyFilter();else renderList();renderTabs();if(tab==='detail')renderDetail();if(tab==='me')renderMe();dirty=true}
$('lang').innerHTML=Object.entries(LANGS).map(([k2,v])=>`<option value="${k2}">${v}</option>`).join('');$('lang').value=lang;
$('lang').onchange=async e=>{await setLang(e.target.value);applyFilter();renderAll();if(tab==='share')renderShare()};

/* boot */
await setLang(lang);readColors();resize();loop();applyFilter();renderAll();
try{
  if(pub){const p=await api.publicPage(decodeURIComponent(pub));if(!p){$('log').innerHTML=`<div class="empty"><b>${t('notFoundT')}</b>${t('notFound')}<br><br><a href="/">${t('home')}</a></div>`;$('shareBtn').hidden=true;return}
    owner=p;setVisits(p.visits.map(v=>({id:uid(),s:v.s,d:v.d,n:v.n||'',c:v.c,p:false})));renderAll();
    const a=document.createElement('div');a.className='acts';a.innerHTML=`<a class="src" href="/">${t('makeMine')} →</a>`;$('log').prepend(a);$('shareBtn').hidden=!visits.size;return}
  session=await api.session();
  if(session){const m=await api.mine();profile=m.profile;canWrite=true;wishes=new Set(m.wishes);setVisits(m.visits.map(fromRow))}
  else{$('shareBtn').hidden=true;tab='log'}
  setNotice(modeNote());renderAll();
  if(live)sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_IN'&&!session&&s)location.reload()});
}catch(e){console.error(e);setNotice(t('loadFail'))}
})();
