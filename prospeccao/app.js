(function(){
const D=window.DADOS, C=D.cols, ZON=D.zonas, ROT=D.rotas, POL=window.POLOS||[];
const ix={};C.forEach((c,i)=>ix[c]=i);
const rows=D.d.map((a,i)=>{const o={i};C.forEach((c,j)=>o[c]=a[j]);return o});
const zName={};ZON.forEach(z=>zName[z.id]=z.nome);
const PLANOS=['Essencial (1)','Profissional (até 3)','Clínica (até 8)'];
const SIG={c:'clínica',i:'consultório individual',f:'telefone fixo',s:'sem site',r:'só rede social',g:'já usa agenda online',P:'prédio com vários consultórios',M:'divide prédio com outros',F:'rede ou franquia',t:'sem telefone no Maps'};
const STS=['','Visitar','Visitada','Interessada','Em teste','Cliente','Sem interesse','Não contatar'];
const COR={A:'#e2c98d',B:'#8fb6dc',C:'#5d7390'};
const KEY='gestodonto-prospeccao-status';
let st={};try{st=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
const kOf=r=>r.n+'@'+r.lat+','+r.lng;
const getS=r=>st[kOf(r)]||'';
function setS(i,v){const r=rows[i];if(v)st[kOf(r)]=v;else delete st[kOf(r)];try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){};document.querySelectorAll('select.st[data-i="'+i+'"]').forEach(s=>s.value=v)}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>n.toLocaleString('pt-BR');
const brl=n=>'R$ '+Math.round(n).toLocaleString('pt-BR');
const mapsLink=r=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.n+' '+(r.s||'')+' Goiânia');
const sigTxt=r=>r.sig.split('').map(c=>c==='P'?'prédio com '+r.pn+' consultórios':c==='M'?'divide prédio com '+(r.pn-1)+(r.pn-1>1?' outros':' outro'):SIG[c]).filter(Boolean).join(' · ');
function telLinks(p){if(!p)return'';const dg=p.replace(/\D/g,'');let h='<a href="tel:+55'+dg+'">Ligar</a>';if(/^\d{2}9\d{8}$/.test(dg))h+='<a href="https://wa.me/55'+dg+'" target="_blank" rel="noopener">WhatsApp</a>';return h}
function siteLink(w){if(!w)return'';return '<a href="https://'+esc(w.replace(/^https?:\/\//,''))+'" target="_blank" rel="noopener">Site</a>'}
function stSel(r){return '<select class="st" data-i="'+r.i+'" aria-label="Status da visita">'+STS.map(s=>'<option value="'+s+'"'+(getS(r)===s?' selected':'')+'>'+(s||'Status: sem marcação')+'</option>').join('')+'</select>'}
function card(r,tag){
  return '<'+tag+' class="'+(tag==='div'?'pp':'cc')+'">'+
  '<h4><span class="tier '+r.t+'">'+r.t+' · '+r.sc+'</span>'+esc(r.n)+'</h4>'+
  '<div class="l">'+esc(r.c||'Odontologia')+(r.r?' · ★ '+r.r.toFixed(1).replace('.',',')+' ('+fmt(r.rv)+')':'')+'</div>'+
  '<div class="l">'+esc(r.s||'Endereço não informado no Maps')+(r.b?' · perto de '+esc(r.b):'')+'</div>'+
  '<div class="l">'+esc(zName[r.z])+(r.rota?' · rota '+r.rota:'')+(r.polo?' · '+esc(r.polo):'')+'</div>'+
  (r.p?'<div class="l">'+esc(r.p)+(r.w?' · '+esc(r.w):'')+'</div>':(r.w?'<div class="l">'+esc(r.w)+'</div>':''))+
  '<div class="'+(tag==='div'?'l':'sg')+'">'+esc(sigTxt(r))+' · plano sugerido: '+PLANOS[r.plano]+'</div>'+
  (r.borda?'<div class="warn">Perto da divisa com Aparecida: confirme a cidade.</div>':'')+
  '<div class="'+(tag==='div'?'acts':'rod')+'">'+telLinks(r.p)+siteLink(r.w)+'<a href="'+mapsLink(r)+'" target="_blank" rel="noopener">Maps</a>'+(tag==='div'?'':'<a class="mini" href="#mapa" data-foco="'+r.i+'">Ver no mapa</a>')+stSel(r)+'</div></'+tag+'>';
}
document.addEventListener('change',e=>{if(e.target.matches('select.st'))setS(+e.target.dataset.i,e.target.value)});

// stats
const nA=rows.filter(r=>r.t==='A').length, nPol=new Set(rows.filter(r=>r.pn>=4).map(r=>r.polo+r.z)).size;
document.getElementById('stats').innerHTML=[[fmt(rows.length),'clínicas e consultórios'],[fmt(nA),'prioridade A'],[ROT.length,'rotas de meio período'],[ZON.length,'regiões'],['R$ 8.660','perda/mês no exemplo']].map(s=>'<div class="stat"><b class="tnum">'+s[0]+'</b><span>'+s[1]+'</span></div>').join('');

// map
const map=L.map('map',{scrollWheelZoom:false,preferCanvas:true}).setView([-16.69,-49.27],12);
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',{maxZoom:19,subdomains:'abcd',attribution:'&copy; OpenStreetMap &copy; CARTO'}).addTo(map);
map.on('focus',()=>map.scrollWheelZoom.enable());map.on('blur',()=>map.scrollWheelZoom.disable());
const R=L.canvas({padding:.3});
const vis={A:true,B:true,C:true};
const mk=rows.map(r=>{const m=L.circleMarker([r.lat,r.lng],{renderer:R,radius:r.t==="A"?5.5:r.t==="B"?4.2:3.2,color:'#061a30',weight:1,fillColor:COR[r.t],fillOpacity:r.t==='C'?.7:.92});m.bindPopup(()=>card(r,'div'),{maxWidth:320});return m});
const layer=L.layerGroup().addTo(map);
function drawOrdered(){layer.clearLayers();['C','B','A'].forEach(t=>{if(vis[t])rows.forEach((r,i)=>{if(r.t===t)layer.addLayer(mk[i])})})}
drawOrdered();
const tg=document.getElementById('toggles');
tg.innerHTML=['A','B','C'].map(t=>'<button class="tg" type="button" data-t="'+t+'" aria-pressed="true"><i style="background:'+COR[t]+'"></i>Prioridade '+t+' · '+fmt(rows.filter(r=>r.t===t).length)+'</button>').join('');
tg.addEventListener('click',e=>{const b=e.target.closest('.tg');if(!b)return;const t=b.dataset.t;vis[t]=!vis[t];b.classList.toggle('off',!vis[t]);b.setAttribute('aria-pressed',vis[t]);drawOrdered()});
const rg=document.getElementById('regioes');
rg.innerHTML=ZON.map((z,k)=>{const L_=rows.filter(r=>r.z===z.id);const a=L_.filter(r=>r.t==='A').length;const nr=ROT.filter(x=>x.z===z.id).length;return '<button class="reg" type="button" data-z="'+z.id+'"><span class="n">'+(k+1)+'</span><span><b>'+esc(z.nome)+'</b><small>'+esc(z.ref)+'</small></span><span class="ct">'+fmt(L_.length)+'<small><em>'+a+' A</em> · '+nr+' rotas</small></span></button>'}).join('');
let hl=null;
function clearHl(){if(hl){map.removeLayer(hl);hl=null}}
rg.addEventListener('click',e=>{const b=e.target.closest('.reg');if(!b)return;rg.querySelectorAll('.reg').forEach(x=>x.classList.toggle('on',x===b));clearHl();const z=+b.dataset.z;const pts=rows.filter(r=>r.z===z).map(r=>[r.lat,r.lng]);map.fitBounds(L.latLngBounds(pts).pad(.05));document.getElementById('mapa').scrollIntoView({behavior:'smooth'})});
function foco(i){const r=rows[i];if(!vis[r.t]){vis[r.t]=true;tg.querySelector('[data-t="'+r.t+'"]').classList.remove('off');drawOrdered()}map.setView([r.lat,r.lng],17);setTimeout(()=>mk[i].openPopup(),350)}
function verRota(id){const ro=ROT.find(x=>x.id===id);clearHl();const pts=[];ro.stops.forEach(s=>{const r=rows[s.ids[0]];pts.push([r.lat,r.lng])});hl=L.layerGroup([L.polyline(pts,{color:'#e2c98d',weight:3,dashArray:'6 8'}),...pts.map((p,k)=>L.marker(p,{icon:L.divIcon({className:'',html:'<div style="width:24px;height:24px;border-radius:50%;background:#e2c98d;color:#061a30;font:800 12px Inter,sans-serif;display:grid;place-items:center;border:2px solid #061a30">'+(k+1)+'</div>',iconSize:[24,24],iconAnchor:[12,12]})}))]).addTo(map);map.fitBounds(L.latLngBounds(pts).pad(.25));document.getElementById('mapa').scrollIntoView({behavior:'smooth'})}
document.addEventListener('click',e=>{const f=e.target.closest('[data-foco]');if(f){e.preventDefault();document.getElementById('mapa').scrollIntoView({behavior:'smooth'});foco(+f.dataset.foco)}const v=e.target.closest('[data-rota]');if(v){e.preventDefault();verRota(v.dataset.rota)}});

// polos
document.getElementById('polos').innerHTML=POL.map((p,k)=>'<article class="polo"><span class="eyebrow">'+String(k+1).padStart(2,'0')+' · '+esc(p.z)+'</span><div class="big tnum">'+p.n+'<small>consultórios no endereço</small></div><h3>'+esc(p.nm)+'</h3><p>'+esc(p.end)+'</p><p>'+p.a+' com prioridade A'+(p.rota?' · faz parte da rota '+p.rota:'')+'</p><div class="acts"><a class="mini" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query='+p.lat.toFixed(5)+','+p.lng.toFixed(5)+'">Abrir no Maps</a>'+(p.rota?'<a class="mini" href="#mapa" data-rota="'+p.rota+'">Ver rota '+p.rota+'</a>':'')+'</div></article>').join('');

// rotas
const tr=document.getElementById('tabsRotas'), lr=document.getElementById('listaRotas');
tr.innerHTML=ZON.map((z,k)=>'<button class="tab'+(k===0?' on':'')+'" type="button" data-z="'+z.id+'">'+(k+1)+'. '+esc(z.nome)+'</button>').join('');
function showRotas(z){lr.innerHTML=ROT.filter(x=>x.z===z).map(ro=>{const first=ro.stops[0];return '<article class="rt"><header><div><span class="id">ROTA '+ro.id+'</span><h3>'+esc(first.nm)+(ro.stops.length>1?' e mais '+(ro.stops.length-1)+' paradas':'')+'</h3></div><span class="meta">'+ro.n+' clínicas<br>~'+String(ro.km).replace('.',',')+' km</span></header><ol>'+ro.stops.map(s=>'<li><b>'+esc(s.nm)+'</b>'+(s.pn>1?' · '+s.pn+' consultórios no endereço':'')+'<span class="cl">'+s.ids.map(i=>'<a href="#mapa" data-foco="'+i+'" style="color:inherit">'+esc(rows[i].n)+' ('+rows[i].t+')</a>').join(' · ')+'</span></li>').join('')+'</ol><div class="acts"><button class="mini" type="button" data-abre>Mostrar clínicas</button><a class="mini" href="'+ro.url+'" target="_blank" rel="noopener">Abrir trajeto no Google Maps</a><a class="mini" href="#mapa" data-rota="'+ro.id+'">Ver no mapa</a></div></article>'}).join('')}
lr.addEventListener('click',e=>{const b=e.target.closest('[data-abre]');if(!b)return;const c=b.closest('.rt');c.classList.toggle('open');b.textContent=c.classList.contains('open')?'Esconder clínicas':'Mostrar clínicas'});
tr.addEventListener('click',e=>{const b=e.target.closest('.tab');if(!b)return;tr.querySelectorAll('.tab').forEach(x=>x.classList.toggle('on',x===b));showRotas(+b.dataset.z)});
showRotas(ZON[0].id);

// lista
const fz=document.getElementById('fz'),ft=document.getElementById('ft'),fp=document.getElementById('fp'),fs=document.getElementById('fs'),q=document.getElementById('q');
ZON.forEach(z=>fz.insertAdjacentHTML('beforeend','<option value="'+z.id+'">'+esc(z.nome)+'</option>'));
STS.slice(1).forEach(s=>fs.insertAdjacentHTML('beforeend','<option>'+s+'</option>'));fs.insertAdjacentHTML('beforeend','<option value="-">Sem marcação</option>');
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const ZO={};ZON.forEach((z,k)=>ZO[z.id]=k);
let lim=60,cur=[];
function filtra(){const t=norm(q.value);cur=rows.filter(r=>(!fz.value||r.z===+fz.value)&&(!ft.value||r.t===ft.value)&&(fp.value===''||r.plano===+fp.value)&&(!fs.value||(fs.value==='-'?!getS(r):getS(r)===fs.value))&&(!t||norm(r.n+' '+r.s+' '+r.polo+' '+r.p+' '+r.b).includes(t))).sort((a,b)=>b.sc-a.sc||ZO[a.z]-ZO[b.z]);render()}
function render(){document.getElementById('cards').innerHTML=cur.length?cur.slice(0,lim).map(r=>card(r,'article')).join(''):'<div class="vazio">Nenhuma clínica com esses filtros.</div>';document.getElementById('cont').textContent=fmt(cur.length)+' clínicas';document.getElementById('maisBtn').hidden=cur.length<=lim}
[fz,ft,fp,fs].forEach(el=>el.addEventListener('change',()=>{lim=60;filtra()}));q.addEventListener('input',()=>{lim=60;filtra()});
document.getElementById('maisBtn').addEventListener('click',()=>{lim+=60;render()});
filtra();
// csv
document.getElementById('csv').addEventListener('click',()=>{const H=['Prioridade','Nota','Clínica','Categoria no Maps','Endereço (Maps)','Perto de (bairro aprox.)','Região','Rota','Prédio','Consultórios no prédio','Telefone','Site/rede social','Avaliação','Nº de avaliações','Sinais','Plano sugerido','Confirmar cidade (divisa Aparecida)','Link Google Maps','Status da visita','Fonte','Coletado em'];
const lst=(cur.length?cur:rows);const L_=[H].concat(lst.map(r=>[r.t,r.sc,r.n,r.c,r.s,r.b,zName[r.z],r.rota,r.polo,r.pn,r.p,r.w,r.r?r.r.toFixed(1).replace('.',','):'',r.rv,sigTxt(r),PLANOS[r.plano],r.borda?'sim':'',mapsLink(r),getS(r),'Google Maps (perfil público da empresa)','08-09/12/2026']));
const csv='﻿'+L_.map(l=>l.map(v=>{v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(';')).join('\r\n');
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='clinicas-goiania-gestodonto.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)});

// speech tabs
const ts=document.getElementById('tabsSpeech');
ts.addEventListener('click',e=>{const b=e.target.closest('.tab');if(!b)return;ts.querySelectorAll('.tab').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.script').forEach(s=>s.hidden=s.dataset.s!==b.dataset.s)});
// calc
const ci=['c1','c2','c3','c4'].map(id=>document.getElementById(id));
function calc(){const [c,t,f,rc]=ci.map(x=>+x.value||0);const fm=c*(f/100)*4.33;const perda=fm*t;const rec=perda*rc/100;
document.getElementById('r1').textContent=fmt(Math.round(fm));document.getElementById('r2').textContent=brl(perda);document.getElementById('r3').textContent=brl(rec);document.getElementById('r4').textContent=brl(rec*12);
document.getElementById('fala').textContent='"Com '+fmt(c)+' consultas por semana, ticket de '+brl(t)+' e '+fmt(f)+'% de faltas, são '+brl(perda)+' por mês de cadeira vazia. Se o lembrete automático recuperar '+fmt(rc)+'% disso, são '+brl(rec)+' de volta todo mês."'}
ci.forEach(x=>x.addEventListener('input',calc));calc();
})();
