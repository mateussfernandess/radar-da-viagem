# Expedição Leitões 26/27

[Ver o mapa interativo](https://mateussfernandess.github.io/radar-da-viagem/) · [Conferir coletas e publicações](https://github.com/mateussfernandess/radar-da-viagem/actions)

Acompanhe o circuito de **27/12/2026 a 01/01/2027** em 43 pontos de Brasília, Goiás, Minas Gerais e São Paulo. O mapa reúne previsão horária, avisos do INMET, notícias, câmeras e imagens das duas travessias.

| Data | Percurso | Janela estimada em Brasília | Distância de referência |
|---|---|---|---|
| 27/12 | Brasília → Cristalina → Uberlândia → Ribeirão Preto → São Paulo | 05h–19h35 | 1.009 km |
| 28/12 | São Paulo · Moema, Ibirapuera e Paulista | 09h–20h | Passeio |
| 29/12 | São Paulo → Fernão Dias → Lavras → São João del-Rei → Ouro Preto | 10h–20h45 | 629 km |
| 30/12 | Ouro Preto · Praça Tiradentes, São Francisco de Assis, Pilar e Casa dos Contos | 09h–19h30 | Passeio |
| 31/12 | Ouro Preto → Ouro Branco → Cristiano Otoni → Santana dos Montes | 12h–14h10 | 97 km |
| 01/01 | Santana dos Montes → Belo Horizonte → Três Marias → Brasília pela BR-040 | 07h–22h35 | 865 km |

O percurso usa vias de referência. Os horários intermediários e as chegadas são aproximações do modelo de rotas. As janelas incluem 90, 60, 15 e 90 minutos de paradas estimadas nos quatro dias de estrada, respectivamente. Os horários dos passeios são sugestões para monitoramento. Em Santana dos Montes a cobertura de 31/12 inclui a virada até 1h do dia seguinte. Ajustar o horário no navegador desloca as previsões daquele dia somente no aparelho.

## Leitura

**Satélite** abre a [travessia do Rio Grande](https://mateussfernandess.github.io/radar-da-viagem/#satelite-grande) entre Delta e Igarapava ou a [travessia do São Francisco](https://mateussfernandess.github.io/radar-da-viagem/#satelite-francisco) junto a Três Marias. Os recortes usam pontos aproximados sobre a rodovia. As referências das travessias estão em `sites` no [traçado](public/route.json). Os horários seguem Brasília.

- [Sentinel-2 L2A, Earth Search e AWS](https://registry.opendata.aws/sentinel-2-l2a-cogs/). Contains modified Copernicus Sentinel data 2026. Recorte em cores naturais de 4 km, resolução de 10 m. O coletor procura a passagem utilizável mais recente e uma referência anterior se a mais recente estiver obstruída. A referência exige no máximo 25% de nuvens e sombras no recorte e nenhuma dessas classes nos 200 m centrais. A classificação SCL é automática e pode errar. A busca considera até 150 dias, limitada pelo tempo e pela cobertura disponíveis. As consultas bem-sucedidas podem ser reaproveitadas por seis horas, mantendo a data de aquisição.
- [NOAA GOES-19, ABI C13](https://registry.opendata.aws/noaa-goes/). Recorte regional de 200 km, norte da grade UTM para cima. A escala de cor representa temperatura de brilho. A rotina busca a varredura recente em cada publicação e omite imagens com mais de 90 minutos. A data do início da varredura não é o horário da publicação.

Os produtos são independentes das câmeras e do índice. Não medem água na pista nem confirmam o estado da estrutura. O link do Google Maps oferece contexto geográfico com imagens de outra época. A etapa de satélite é opcional e tem tempo limitado para preservar a atualização dos avisos.

Abra o [mosaico de câmeras](https://mateussfernandess.github.io/radar-da-viagem/#cameras) pelo rodapé. A camada **Câmeras** do mapa agrupa os pontos de observação por cidade de referência. Selecione a data para filtrar o trecho ou uma cidade para abrir seus visores. As duas pontes têm atalhos para boletins e notícias, sem cobertura visual confirmada.

Há 14 referências em 12 pontos, entre elas as imagens da [CET](https://cameras.cetsp.com.br/) em São Paulo. A câmera da região de Três Marias não equivale a uma vista direta da ponte. Os visores podem estar indisponíveis.

Confira a hora da imagem na fonte. A recarga do visor a cada dez minutos com o painel aberto não comprova que houve nova captura. Por precaução, desconsidere cenas sem hora verificável ou com mais de trinta minutos. Uma câmera urbana não mostra as condições de toda a rodovia. A previsão junto às imagens sempre considera as três horas seguintes à consulta, inclusive em datas futuras. A visibilidade é o mínimo das amostras horárias disponíveis do modelo. Imagens e visibilidade não alteram o índice. A tela também destaca avisos e menções regionais das últimas 48 horas, sujeitas à cobertura das fontes.

Toque no **Leitão Repórter** para abrir o boletim do trecho. O mascote reage ao pior índice da aba, mesmo ao consultar um ponto específico. Fica atento em previsões distantes e ao detectar relatos recentes de possíveis impactos ou cobertura parcial. Ele não estima a chance de concluir a viagem.

- **Agora** considera os intervalos horários que cruzam as próximas três horas em todos os pontos. As datas usam uma janela de uma hora antes e depois do horário de passagem e os períodos de visita em São Paulo e Ouro Preto.
- **Índice** mostra a maior contribuição isolada de chuva em uma hora, chuva nas últimas 24 horas até o momento simulado, rajada, probabilidade de precipitação, trovoada ou aviso aplicável. A função `risk` em `public/weather.js` define as curvas. É um indicador próprio de triagem. Não tem calibração como probabilidade de inundação ou acidente.
- **Avisos e vias** mostra vigência e cobertura dos avisos disponíveis e o link para os boletins rodoviários. O INMET usa municípios ou polígonos para selecionar avisos, incluindo as duas margens em travessias. Cobertura parcial e dados antigos recebem sinalização.
- **Notícias** reúne menções a 12 rodovias e aos dois destinos urbanos nos últimos sete dias, com filtro por estrada, localidade e assunto. Homônimos, trechos distantes e atrasos de indexação são possíveis. A busca é limitada aos títulos e ao conteúdo distribuído pelos feeds. Notícias não entram no índice.

**Não atravesse áreas alagadas.** Verifique boletins, bloqueios e sinalização em campo. O traçado simplifica curvas e acessos e não deve ser usado para navegação. Os dados de modelo não representam leituras de sensores na pista. Em horizontes superiores a 72 horas, use apenas como tendência.

## Operação

O [modo Android Auto](central/ANDROID-AUTO.md) exibe o trecho do dia e o ponto de maior risco nas próximas três horas na central. O [boletim da central](https://mateussfernandess.github.io/radar-da-viagem/estrada.json) acompanha o calendário local de partida até 02/01 às 03h de Brasília. Fora desse período considera toda a rota. Não usa GPS. A janela parte do instante da coleta e o app verifica a validade antes de desenhar o mapa. Os valores não informam se há bloqueio ou água na pista.

Se a cobertura estiver incompleta, um máximo inferior a 30 fica oculto. Sinais relevantes independentes, como uma rajada mesmo quando a chuva está ausente, permanecem visíveis. Um aviso preservado em uma consulta parcial mantém sua própria hora de coleta e validade. Se uma fonte de notícias limitar os acessos, o coletor respeita a pausa solicitada e preserva as datas originais dos itens.

O GitHub Actions executa testes, coleta, consolida e publica a pasta `public` nos minutos 13 e 43 de cada hora, a cada alteração na branch principal ou por disparo manual. A execução é sujeita a atrasos, indisponibilidade das fontes e às regras de inatividade do GitHub. O navegador verifica a coleta a cada 10 minutos. Previsões com mais de 3 h e avisos consultados há mais de 90 min são descartados do índice. O estado local mantém horários personalizados e o último conjunto disponível.

Para validar em Node.js 22 ou superior, execute `node test.mjs`, `node test-estrada.mjs` e `node test-news.mjs`. Com internet, execute `node pipeline.mjs` e `node news.mjs`, depois sirva a pasta `public` com um servidor HTTP local. A cópia `track.js` é a rota de `route.json` declarada como constante para os scripts do navegador.

## Fontes

### Imagens das pontes

O botão Satélite abre os recortes centrados nas pontes do Rio Grande (BR-050) e do Rio São Francisco (BR-040). A imagem do GOES-19 é regional. As quatro camadas de solo têm datas e resoluções independentes. Nenhuma delas entra no índice de risco ou atesta a situação da pista.

- Foto usa dados modificados do Sentinel-2 do Copernicus, com máscara local de nuvens e sombras. O recorte tem 4 km de lado.
- Brasil usa o arquivo histórico [CBERS-4A/WPM do INPE](https://data.inpe.br/dados/cbers-4a/), banda pancromática de 2 m, janela de 500 m e contraste ajustado. Os recortes do [INPE](https://data.inpe.br/bdc/stac/v1/collections/CB4A-WPM-L4-DN-1) usam [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Os recortes de [CBERS on AWS](https://registry.opendata.aws/cbers/) são distribuídos sob [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). A imagem pode ser de anos anteriores. O [INPE anunciou mudança na autenticação](https://data.inpe.br/autenticacao-big-bdc/) para depois de 04/01/2027.
- Radar compara passagens da mesma órbita e satélite [Sentinel-1 RTC](https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc) via Microsoft Planetary Computer, processadas pela Catalyst, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recorte VV em grade de 10 m, filtro de mediana 3 × 3 e contraste fixo de −18 a 0 dB. Uma área escura pode ter várias causas. Contains modified Copernicus Sentinel data 2026.
- Cheias usa [Copernicus EMS GFM](https://stac.eodc.eu/api/v1/collections/GFM), com a máscara de exclusão, a referência mensal e a classificação de inundação do mesmo item. A grade de 20 m é reamostrada por vizinho mais próximo. A área avaliada é a fração de pixels válidos no quadro de 4 × 4 km, mesmo ao ampliar. Células excluídas e sem dados são distintas. Contains modified Copernicus Emergency Management Service information 2026.

O processamento adicional publica satellite/detail.json e pequenos recortes. O serviço tenta renovar o catálogo de radar a cada quatro horas e o arquivo do INPE diariamente, preservando a data de aquisição. O mapa de cheias expira em 40 dias e as imagens de radar em 45 dias. A indisponibilidade de uma camada não bloqueia a publicação meteorológica.

### Meteorologia e cartografia

[Open-Meteo](https://open-meteo.com/en/docs) sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) com transformação em índices e agregações. [INMET](https://avisos.inmet.gov.br/). Notícias pelo Google Notícias e pelos feeds regionais do g1. As matérias continuam nos sites de origem.

Traçado de referência calculado pelo [OSRM](https://project-osrm.org/) em dezembro de 2026. As linhas tracejadas dos passeios representam a sequência dos locais de visita. Dados de [Natural Earth](https://www.naturalearthdata.com/) e [© colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright). Relevo de Jonathan de Ferranti, Viewfinder Panoramas, via [Jaanga Terrain](https://github.com/jaanga/terrain), reamostrado e exagerado em altura. Créditos e processamento em [terrain.json](public/terrain.json). Renderização em [Three.js r160](public/three-LICENSE.txt).

