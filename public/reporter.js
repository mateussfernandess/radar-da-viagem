const tones=['#5ce5c1','#ffd170','#ffab65','#ff797e','#c3d6ea','#75ead8'];
const moods=['Tranquilo','Atento','Preocupado','Alerta','Sem dados','Encerrado'];
const roadGroups=[[],["BR-040","BR-050","SP-330","SP-348"],["São Paulo"],["BR-381","BR-265","BR-383","MG-030","MG-443","MG-129"],["Ouro Preto"],["MG-129","BR-040","AMG-405"],["AMG-405","BR-040"]];
function moodFor(r,now,trip,attention){
 if(trip&&r.rows.every(x=>x.to<now))return 5;
 if(r.score>=80)return 3;
 if(r.score>=55)return 2;
 if(!valid(r.score)||r.count<r.rows.length)return 4;
 if(r.partial||r.score>=30||r.rows.some(x=>!x.noticeOK)||attention||trip&&r.rows[0].eta-now>72*H)return 1;
 return 0
}
function briefing(){
 const r=reports[day],now=Date.now(),roads=roadGroups[day],remote=day&&r.rows[0].eta-now>72*H;
 const list=withinWeek(news).filter(x=>x.local&&(!day||(x.localRoads||x.roads).some(t=>roads.includes(t))));
 const important=list.filter(x=>relevant.test(x.title));
 const recent=important.filter(x=>now-x.at<=48*H&&/interdi|bloque|alag|inund|transbord|ponte|desmoron|enchente/i.test(x.title));
 const incomplete=!fresh(news,now,100*M)||!news?.ok;
 const index=moodFor(r,now,day,incomplete||recent.length>0);
 return {r,index,remote,now,recent,incomplete,list:[...new Set([...recent,...important,...list])].slice(0,3)}
}
function picStyle(n){return 'background-position:'+n%3*50+'% '+(n>=3?100:0)+'%'}
function updateReporter(){
 const {index,r}=briefing(),el=$('reporter');
 el.hidden=false;el.style.setProperty('--mood',tones[index]);
 $('mood').textContent=moods[index];$('avatar').style.cssText=picStyle(index);
 el.title='Leitão Repórter · '+moods[index]+' · Ler boletim';
 el.setAttribute('aria-label',el.title)
}
function openBulletin(){
 const {r,index,remote,now,recent,incomplete,list}=briefing(),b=r.best;
 const lines=[
  'O modelo indica risco meteorológico baixo neste período. Antes de sair, vale conferir se a estrada está liberada.',
  remote?'Ainda faltam mais de três dias. Vamos conferir a previsão de novo na véspera.':recent.length?'Há notícia recente de possível impacto na região. Confira o trecho exato e se houve liberação.':'Estou de olho no trecho. Confira a previsão e os boletins antes de seguir.',
  'O risco meteorológico é alto neste período. Confira os avisos e avalie mudar o horário de saída.',
  'O risco meteorológico é muito alto. Evite se expor e siga as orientações das autoridades.',
  'Faltam dados para avaliar todo o trecho. Confira as fontes oficiais antes de decidir.',
  'Este período já passou. Escolha Agora para ver as próximas três horas.'
 ];
 let html='<div class="headline" style="--mood:'+tones[index]+'"><div class="pig" style="'+picStyle(index)+'"></div><div><strong>'+moods[index]+'</strong><p>'+lines[index]+'</p></div></div>';
 if(index!==5){
  html+='<h3>'+legs[day].name+' · '+(day?date(r.rows[0].eta,r.rows[0].p.offset):'próximas 3 h')+'</h3>';
  if(b&&valid(r.score))html+='<p>Maior índice meteorológico entre os pontos cobertos, <strong>'+r.score+'/100 em '+b.p.name+'</strong> ('+localRange(b)+', hora local). Principal fator · '+b.reason.toLowerCase()+'.</p>';
  if(r.partial||incomplete)html+='<p class="note warn">Cobertura parcial · '+[r.rows.some(x=>x.missing||!valid(x.score))?'previsões':'',r.rows.some(x=>!x.noticeOK)?'avisos oficiais':'',incomplete?'notícias':''].filter(Boolean).join(', ')+'.</p>';
  const tips=['Confira as duas travessias no painel de satélite.','Na BR-050, confira a travessia do Rio Grande e os boletins de trânsito no sentido São Paulo.','Confira o CGE antes de sair para o Ibirapuera e a Paulista.','A passagem por Lavras e São João del-Rei pode se estender até a noite. Confira a visibilidade na serra.','Confira os avisos de chuva antes de caminhar pelas ladeiras do centro histórico.','Confira a MG-129 e o acesso por Cristiano Otoni antes de seguir para Santana dos Montes.','A volta pela BR-040 pode se estender até a noite. Confira a travessia do São Francisco em Três Marias.'];
  html+='<div class="notice">'+tips[day]+'</div>';
  html+='<button class="action" id="reportAlerts">'+icon('bell',17)+' Consultar avisos e rodovias</button>';
  html+='<h3>Câmeras do trecho</h3><p class="sub">'+esc(cameraBrief(r.rows))+'</p><button class="action" id="reportCameras">'+icon('camera',17)+' Ver imagens atuais</button>';
  html+='<h3>Notícias com referência local</h3>';
  html+=list.length?list.map(x=>'<article><div class="newsmarks">'+x.roads.filter(k=>mainRoads.includes(k)).map(k=>'<b>'+esc(k)+'</b>').join('')+'</div>'+link(x.url,x.title)+'<p class="sub">'+esc(x.source)+' · '+date(x.at)+' às '+time(x.at)+' BRT</p></article>').join(''):'<p class="sub">Sem notícias locais identificadas nesta consulta.</p>';
  html+='<button class="action" id="reportNews">'+icon('news',17)+' Todas as notícias</button>';
 }
 html+='<p class="note">O repórter considera o trecho inteiro desta aba. Ele fica atento a previsões distantes, cobertura incompleta ou menções recentes a bloqueios e cheias. Uma manchete não confirma a situação da pista. O índice não é a probabilidade de a viagem dar certo.</p>';
 show('Boletim do Leitão Repórter',html,'bulletin');
 if($('reportAlerts'))$('reportAlerts').onclick=alerts;
 if($('reportCameras'))$('reportCameras').onclick=()=>openCameras();
 if($('reportNews'))$('reportNews').onclick=()=>openRoad()
}
$('reporter').onclick=openBulletin;

