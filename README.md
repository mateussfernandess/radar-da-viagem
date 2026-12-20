# Expedição Leitões 26/27

[Ver o mapa interativo](https://mateussfernandess.github.io/radar-da-viagem/) · [Conferir coletas e publicações](https://github.com/mateussfernandess/radar-da-viagem/actions)

De Brasília a Pedro Juan Caballero, com retorno por Campo Grande. A aplicação combina previsão horária, avisos de chuva e vento e notícias sobre rodovias do corredor. Os horários de passagem são estimativas. A saída em 01/01 é ajustável e começa em 08h de Mato Grosso do Sul.

## Leitura

**Satélite** abre a [ponte do Rio Dourados](https://mateussfernandess.github.io/radar-da-viagem/#satelite-dou) ou a [ponte do Rio Brilhante](https://mateussfernandess.github.io/radar-da-viagem/#satelite-bri). O centro segue o [cadastro da Agesul, páginas 132 e 133](https://www.agesul.ms.gov.br/wp-content/uploads/2026/07/SRE_MS_2026_PE.pdf#page=132). A escala pode ser alterada entre 1, 2 e 4 km de lado. Os horários das imagens são de MS e independem da aba de previsão.

- [Sentinel-2 L2A, Earth Search e AWS](https://registry.opendata.aws/sentinel-2-l2a-cogs/). Contains modified Copernicus Sentinel data 2026. Recorte em cores naturais de 4 km, resolução de 10 m. O coletor procura a passagem utilizável mais recente e uma referência anterior se a mais recente estiver obstruída. A referência exige no máximo 25% de nuvens e sombras no recorte e nenhuma dessas classes nos 200 m centrais. A classificação SCL é automática e pode errar. A busca considera até 150 dias, limitada pelo tempo e pela cobertura disponíveis. As consultas bem-sucedidas podem ser reaproveitadas por seis horas, mantendo a data de aquisição.
- [NOAA GOES-19, ABI C13](https://registry.opendata.aws/noaa-goes/). Recorte regional de 200 km, norte da grade UTM para cima. A escala de cor representa temperatura de brilho. A rotina busca a varredura recente em cada publicação e omite imagens com mais de 90 minutos. A data do início da varredura não é o horário da publicação.

Os produtos são independentes das câmeras e do índice. Não medem água na pista nem confirmam o estado da estrutura. O link do Google Maps oferece contexto geográfico com imagens de outra época. A etapa de satélite é opcional e tem tempo limitado para preservar a atualização dos avisos.

Abra o [mosaico de câmeras](https://mateussfernandess.github.io/radar-da-viagem/#cameras) pelo rodapé. A camada **Câmeras** do mapa agrupa os pontos de observação por cidade de referência. Selecione a data para filtrar o trecho ou uma cidade para abrir seus visores. As duas pontes têm atalhos para boletins e notícias, sem cobertura visual confirmada.

São dez referências em seis grupos. Seis visores mostram imagens e histórico de 24 horas pelo [Windy](https://embed.windy.com/config/webcam), dois usam a incorporação do [OpenCCTV](https://opencctv.org/terms) e dois dão acesso aos vídeos do [FiberCam](https://www.fibernetms.com.br/servicos/fibercam). Em Campo Grande, o panorama do Bahamas também tem link para o [Clima ao Vivo](https://www.climaaovivo.com.br/ms/campo-grande). Os vídeos externos abrem na fonte. Os visores carregam sob demanda e são removidos ao fechar. Não há cópia de fotos no repositório.

Confira a hora da imagem na fonte. A recarga do visor a cada dez minutos com o painel aberto não comprova que houve nova captura. Por precaução, desconsidere cenas sem hora verificável ou com mais de trinta minutos. Uma câmera urbana não mostra as condições de toda a rodovia. A previsão junto às imagens sempre considera as três horas seguintes à consulta, inclusive em datas futuras. A visibilidade é o mínimo das amostras horárias disponíveis do modelo. Imagens e visibilidade não alteram o índice. A tela também destaca avisos e menções regionais das últimas 48 horas, sujeitas à cobertura das fontes.

Toque no **Leitão Repórter** para abrir o boletim do trecho. O mascote reage ao pior índice da aba, mesmo ao consultar um ponto específico. Fica atento em previsões distantes e ao detectar relatos recentes de possíveis impactos ou cobertura parcial. Ele não estima a chance de concluir a viagem. Na MS-162 e MS-164 o painel usa também as posições das pontes sobre os rios Brilhante e Dourados do cadastro da Agesul. Não há medição do nível da água.

- **Agora** considera os intervalos horários que cruzam as próximas três horas em todos os pontos. As datas usam uma janela de uma hora antes e depois do horário de passagem e o período do passeio na fronteira.
- **Índice** mostra a maior contribuição isolada de chuva em uma hora, chuva nas últimas 24 horas até o momento simulado, rajada, probabilidade de precipitação, trovoada ou aviso aplicável. A função `risk` em `public/weather.js` define as curvas. É um indicador próprio de triagem. Não tem calibração como probabilidade de inundação ou acidente.
- **Avisos e vias** mostra vigência e cobertura dos avisos disponíveis e o link para os boletins rodoviários. O INMET usa municípios ou polígonos e a DMH usa polígonos CAP. Cobertura parcial e dados antigos recebem sinalização.
- **Notícias** reúne menções a 12 rodovias nos últimos sete dias, com filtro por estrada, localidade e assunto. Homônimos, trechos distantes e atrasos de indexação são possíveis. A busca é limitada aos títulos e ao conteúdo distribuído pelos feeds. Notícias não entram no índice.

**Não atravesse áreas alagadas.** Verifique boletins, bloqueios e sinalização em campo. O traçado simplifica curvas e acessos e não deve ser usado para navegação. Os dados de modelo não representam leituras de sensores na pista. Em horizontes superiores a 72 horas, use apenas como tendência.

## Operação

O [modo Android Auto](central/ANDROID-AUTO.md) exibe o trecho do dia e o ponto de maior risco nas próximas três horas na central. O [boletim da central](https://mateussfernandess.github.io/radar-da-viagem/estrada.json) acompanha o calendário local de partida até 02/01 às 03h de Brasília. Fora desse período considera toda a rota. Não usa GPS. A janela parte do instante da coleta e o app verifica a validade antes de desenhar o mapa. Os valores não informam se há bloqueio ou água na pista.

Se a cobertura estiver incompleta, um máximo inferior a 30 fica oculto. Sinais relevantes independentes, como uma rajada mesmo quando a chuva está ausente, permanecem visíveis. Um aviso preservado em uma consulta parcial mantém sua própria hora de coleta e validade. Se uma fonte de notícias limitar os acessos, o coletor respeita a pausa solicitada e preserva as datas originais dos itens.

O GitHub Actions executa testes, coleta, consolida e publica a pasta `public` nos minutos 13 e 43 de cada hora, a cada alteração na branch principal ou por disparo manual. A execução é sujeita a atrasos, indisponibilidade das fontes e às regras de inatividade do GitHub. O navegador verifica a coleta a cada 10 minutos. Previsões com mais de 3 h e avisos consultados há mais de 90 min são descartados do índice. O estado local mantém horários personalizados e o último conjunto disponível.

Para validar em Node.js 22 ou superior, execute `node test.mjs` e `node test-news.mjs`. Com internet, execute `node pipeline.mjs` e `node news.mjs`, depois sirva a pasta `public` com um servidor HTTP local. A cópia `track.js` é a rota de `route.json` declarada como constante para os scripts do navegador.

## Fontes

[Open-Meteo](https://open-meteo.com/en/docs) sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) com transformação em índices e agregações. [INMET](https://avisos.inmet.gov.br/) e [DMH](https://www.meteorologia.gov.py/avisos/). Google Notícias, Campo Grande News, Ponta Porã Informa e g1. As matérias continuam nos sites de origem.

[DNIT, SNV 202604A](https://www.gov.br/dnit/pt-br/assuntos/atlas-e-mapas/pnv-e-snv) via [snv-geojson](https://github.com/lucaasmeiraf/snv-geojson), [Natural Earth](https://www.naturalearthdata.com/) e [© colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright). Relevo de Jonathan de Ferranti, Viewfinder Panoramas, via [Jaanga Terrain](https://github.com/jaanga/terrain), reamostrado e exagerado em altura. Créditos e processamento em [terrain.json](public/terrain.json). Renderização em [Three.js r160](public/three-LICENSE.txt).

