# Expedição Leitões 26/27 no Android Auto

O **Radar da Viagem** foi criado para rodar no Galaxy S26 Ultra e aparecer na tela do BYD Song Plus pelo Android Auto. A interface fica na central. O app usa o trecho programado para o dia, sem seguir a posição do carro por GPS.

Use a **versão 1.1.0 ou posterior** para o roteiro Brasília → São Paulo → Ouro Preto → Santana dos Montes → Brasília. A versão 1.0.0 rejeita coordenadas a leste de 46° O, incluindo Ouro Preto.

De 27/12/2026 a 01/01/2027, a central muda de etapa à meia-noite de Brasília. Nos dias 28 e 30 mostra somente os pontos urbanos de São Paulo e Ouro Preto, respectivamente. O retorno continua selecionado até as 03h de 02/01. Fora dessa janela aparece a rota completa.

## Obter o pacote de teste

Entre no GitHub e abra [Actions](https://github.com/mateussfernandess/radar-da-viagem/actions). Escolha a execução bem-sucedida do Android Auto para a versão desejada. Em **Artifacts**, baixe e extraia o ZIP que contém o APK de depuração (`*-debug.apk`). O [GitHub exige login](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts) para baixar artefatos.

## Instalar para testar no BYD

O [Google exige uma origem confiável no carro real](https://developer.android.com/training/cars/testing). A opção “Fontes desconhecidas” do Android Auto não se aplica a este app, que usa a Car App Library. Use o **Compartilhamento interno de apps**.

1. **Responsável pelo app** — No [Play Console](https://play.google.com/console/), confirme o acesso ao app `br.com.radardaviagem.auto` e a autorização para fazer uploads. Restrinja o download à conta Google do testador. Ela precisa ter acesso à ficha do app no Google Play.
2. **Envio** — Na [página de compartilhamento interno](https://play.google.com/console/internal-app-sharing/), envie o APK de depuração e confirme. O Google assina novamente o pacote e gera um link válido por 60 dias. O ZIP do GitHub não é esse link.
3. **S26 Ultra** — Atualize o Android Auto. Na Play Store, abra **Perfil → Configurações → Sobre** e toque sete vezes em **Versão da Play Store**. Ative **Compartilhamento interno de apps** nas configurações. Abra o link gerado com a conta autorizada e instale pela Play Store. Se houver conflito de assinatura com o APK de bancada, remova apenas a cópia de teste do Radar antes de instalar.
4. **BYD estacionado** — Conecte o Galaxy ao Android Auto como de costume. Abra a lista de apps da central e selecione **Radar da Viagem**. Se ele não aparecer, confira a origem da instalação, a lista de apps habilitados no Android Auto e reconecte o telefone.

Sem acesso de upload, ainda é possível fazer o teste de bancada abaixo. Se a Play negar o download por falta de acesso à ficha, o responsável pode criar uma [faixa de teste interno](https://support.google.com/googleplay/android-developer/answer/9845334?hl=pt-BR) com um AAB de lançamento assinado, adicionar o testador e enviar o link de adesão. Essa faixa é separada do [compartilhamento por link](https://support.google.com/googleplay/android-developer/answer/9844679?hl=pt-BR).

## Simular a central no Windows

1. No Android Studio, abra **SDK Manager → SDK Tools**. Instale **Android SDK Platform-Tools** e **Android Auto Desktop Head Unit Emulator** (DHU).
2. Entre na Play Store do Galaxy e atualize o Android Auto. Para a bancada, habilite a depuração USB do Android. No Android Auto, toque em **Versão** e dez vezes nas informações de versão e permissões. Confirme o modo de desenvolvedor e escolha **Iniciar servidor da unidade principal** no menu. Permita adicionar novos carros.
3. Conecte o Galaxy desbloqueado por USB ao seu computador e autorize a depuração. Abra o PowerShell na pasta que contém apenas o APK desejado. Ajuste o caminho do SDK se necessário. Prossiga se `devices` listar apenas o Galaxy no estado `device`. Pule a linha `install` se já instalou pelo Google Play.

```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$adb = Join-Path $sdk "platform-tools\adb.exe"
& $adb devices
& $adb install -r (Get-Item -Path .\*-debug.apk).FullName
& $adb forward tcp:5277 tcp:5277
& "$sdk\extras\google\auto\desktop-head-unit.exe"
```

4. No [console da DHU](https://developer.android.com/training/cars/testing/dhu), teste `day`, `night` e `restrict all`. Ao concluir, feche a DHU, execute `& $adb forward --remove tcp:5277`, pare o servidor no telefone e restaure as configurações de depuração.

## Conferência antes da viagem

- Compare trecho, ponto de maior risco, índice e hora da coleta em horário de Brasília (BRT) com o [boletim do Android Auto](https://mateussfernandess.github.io/radar-da-viagem/estrada.json). A janela é de três horas. As abas de datas do site usam horários de passagem e podem divergir.
- Na bancada, corte a internet e aguarde a validade indicada por `until` (milissegundos Unix). O índice vencido deve desaparecer. Restabeleça a rede e confira o retorno dos dados após a atualização.
- No BYD estacionado, alterne entre o radar e o navegador, desconecte e reconecte. Confira a legibilidade do mapa e dos avisos. A aprovação na bancada não comprova a projeção no carro.

O índice meteorológico não confirma passagem livre. Consulte as interdições oficiais antes de partir e nunca atravesse um trecho alagado.
