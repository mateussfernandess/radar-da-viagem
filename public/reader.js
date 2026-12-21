let filter='all',localOnly=false,traffic=false,moreItems=30;
const mainRoads=["BR-040","BR-050","SP-330","SP-348","BR-381","BR-265","BR-383","MG-030","MG-443","MG-129","BR-356","AMG-405","São Paulo","Ouro Preto"];
const withinWeek=n=>(n?.items||[]).filter(x=>x.at>=Date.now()-168*H&&x.at<=Date.now()+5*M&&/^https:\/\//i.test(x.url)&&x.roads?.some(r=>mainRoads.includes(r)));
const relevant=/interdi|bloque|acident|colis|batid|capot|ponte|alag|inund|desvi|enxurr|cheia|chuva|libera|tráfego|trânsito|queda|pare e siga|água|erosão|cratera|obras|danifica|pista|atoleiro|arrast|desmoron|tomba|transbord|asfalt|buraco|lentidão|tempestade|enchente/i;
function newsCount(){
 const n=withinWeek(news).filter(x=>x.local).length;
 $('newsQty').textContent=n>99?'99+':n||'';$('newsQty').hidden=!n;
 $('openNews').title=n+' matérias com referência local nos últimos sete dias';
 if(reports.length)updateReporter();
 if(modalKey==='cameras')updateCameraWeather();
}
function showNews(){
 const all=withinWeek(news);
 const stale=!fresh(news,Date.now(),100*M);
 const meta=news?((valid(news.at)?'Coleta de '+date(news.at)+' às '+time(news.at)+' BRT':'Sem coleta válida')+' · '+news.feeds+' de '+news.totalFeeds+' consultas concluídas.'):'Aguardando dados do agregador.';
 show('Notícias do percurso','<p class="sub">'+meta+'</p>'+
 (news&&(!news.ok||stale)?'<div class="notice">'+(stale?'Coleta desatualizada. ':'')+(!news.ok?'Cobertura parcial das fontes. ':'')+'Confira também os boletins oficiais.</div>':'')+
 '<p style="margin:10px 0">Últimos 7 dias. Uma menção pode ser de outro trecho ou de uma ocorrência já encerrada. Desmarque os filtros para ver todas as citações.</p>'+
 '<div id="filters"><label>Rodovia ou cidade<select id="road"><option value="all">Todas ('+all.length+')</option>'+mainRoads.map(r=>'<option value="'+r+'">'+r+' ('+all.filter(x=>x.roads.includes(r)).length+')</option>').join('')+'</select></label><label><input id="localonly" type="checkbox"> Cidades da rota</label><label><input id="traffic" type="checkbox"> Trânsito e chuva</label></div>'+
 '<div id="articles"></div><p class="note">Fontes · Google Notícias e feeds regionais. A busca considera as siglas no título ou no texto fornecido pelo feed regional. O filtro de cidades usa menções de localidades e o de trânsito e chuva usa palavras do título. A cobertura não é exaustiva. As notícias não alteram o índice.</p><p>'+link(channels.road,'Consultar a Polícia Rodoviária Federal')+'</p>','news');
 $('road').value=filter;$('localonly').checked=localOnly;$('traffic').checked=traffic;
 function populate(){
  const items=all.filter(x=>(filter==='all'||x.roads.includes(filter))&&(!localOnly||(filter==='all'?x.local:(x.localRoads||[]).includes(filter)))&&(!traffic||relevant.test(x.title)));
  $('articles').innerHTML='<p class="sub" style="margin-top:14px">'+items.length+' '+(items.length===1?'matéria':'matérias')+' · Mais recentes primeiro</p>'+
    (items.length?items.slice(0,moreItems).map(x=>'<article><div class="newsmarks">'+x.roads.filter(r=>mainRoads.includes(r)).map(k=>'<b>'+esc(k)+'</b>').join('')+((filter==='all'?x.local:(x.localRoads||[]).includes(filter))?'<span>Referência local</span>':'<span>Trecho a conferir</span>')+'</div>'+link(x.url,x.title)+'<p class="sub">'+esc(x.source)+' · '+date(x.at)+' às '+time(x.at)+' BRT'+(x.via==='texto'?' · Menção no texto':'')+'</p></article>').join(''):'<p class="note">Nenhuma matéria disponível para este filtro. Isso não confirma que a pista está livre.</p>')+
    (items.length>moreItems?'<button id="moreItems" class="action">Ver mais notícias</button>':'');
  if($('moreItems'))$('moreItems').onclick=()=>{moreItems+=30;populate()}
 }
 $('filters').onchange=()=>{filter=$('road').value;localOnly=$('localonly').checked;traffic=$('traffic').checked;moreItems=30;populate()};
 populate()
}
function openRoad(road='all'){
 filter=road;localOnly=road==='all'&&withinWeek(news).some(x=>x.local);traffic=false;moreItems=30;showNews()
}
$('openNews').onclick=()=>openRoad();
start();

