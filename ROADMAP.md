# Roteiro

Objetivo: uma pessoa abre a sala no celular, no notebook ou na TV; os convidados entram pelo próprio celular, com QR code ou código, sem instalar nada nem criar conta. Eles escolhem músicas da base, buscam no YouTube ou colam um link, e tudo cai na mesma fila. Quem nunca usou pede uma música em menos de 30 segundos.

## Lista, em ordem

- [x] 1. **Testes no repositório:** fluxo celular → TV com broker e player falsos, com um comando e no GitHub Actions.
- [x] 2. **Colar link do YouTube no celular:** youtube.com, youtu.be, shorts e o link do botão Compartilhar; título e capa antes de pedir; aviso na hora se o vídeo não puder tocar no app.
- [ ] 3. **Base em arquivo próprio (`catalogo.json`):** música, artista, estilo, idioma, vídeos em ordem de preferência e data da verificação. Migrar as 92 músicas e achar vídeo para as 62 que não têm. *Depende da chave do YouTube para achar e conferir vídeos.*
- [ ] 4. **Robô diário da base:** procura karaokês, confere se existe, se toca fora do YouTube e no Brasil, remove repetidos, troca vídeos mortos. Meta: 500 músicas, depois 2.000. *Robô pronto e testado na rodada 10 com um YouTube simulado. Falta rodar de verdade: precisa da chave e do pull request no branch principal.*
- [x] 5. **Busca única no celular:** primeiro a base, tolerando acento e erro de digitação; depois o YouTube.
- [x] 6. **Sala:** quem está conectado, remover ou reordenar o próprio pedido, revezamento, e dono da sala com pausar, pular, remover e volume.
- [ ] 7. **Conexão estável:** reconectar sozinho, não perder a fila, e trocar o broker público por um serviço com controle de acesso. *Reconexão e fila: feitas na rodada 6. Falta só a troca do serviço, que espera o Supabase da VPS.*
- [x] 8. **Tela da TV:** legível a 3 metros, próximos cantores e QR code sempre visíveis, uso completo pelo controle remoto.
- [x] 9. **Instalável no celular (PWA)** e, por último, app para Android TV / Google TV. *PWA: rodada 8. App de TV: rodada 11.*
- [x] 10. **Diversão:** nota mais justa, dueto, favoritos, histórico da festa e ranking da noite.

## Regras

- Só a API e o player oficiais do YouTube. Não baixar vídeo nem áudio, não extrair dados das páginas, não cobrir o player nem os anúncios, revalidar a cada 30 dias os dados guardados.
- Economizar a cota: ler playlists de canais e verificar vídeos em lote antes de fazer buscas.
- A chave do YouTube nunca entra no código, no commit nem no log.
- Só entra na base vídeo que a API confirmou.
- Nome, visual e textos próprios.
- Não enfraquecer nem apagar teste para passar.
- Pedir aprovação antes de juntar o pull request, publicar no site, criar serviço pago ou banco de dados, ou publicar em loja.

## Descobertas a tratar

- **Antes de abrir ao público:** trocar `TESTE_INTERNO` para `false` em `karaoke.html` e `karaokefila.html`. Pedido em 27/12/2026: enquanto o teste é interno, sala fixa (123456) e PIN de dono sempre 1234. Nesse modo, qualquer pessoa com o endereço entra e controla a sala, e duas TVs abertas recebem os mesmos pedidos.
- **Item 3, falta:** achar vídeo para as 67 músicas que não têm (62 que nunca tiveram e 5 que perderam o único). A ferramenta está pronta (`npm run base -- buscar`) e espera a chave do YouTube.
- **Banco de dados:** decidido em 27/12/2026, num schema próprio (`karaoke`) no Supabase da VPS. O SQL está em `banco/`, testado com os papéis do Supabase (público só lê, `service_role` grava). Falta rodar na VPS, expor o schema na API e ligar o app, mantendo a cópia embutida como reserva. O Realtime do mesmo Supabase é o candidato para o item 7.
- **App de TV:** no player do YouTube, o botão "Pular anúncio" só aceita clique; as setas do controle não entram nele. Testar na TV de verdade e considerar no app de Android TV.
- **Começo da festa:** quando chega o primeiro pedido, alguém ainda precisa apertar ▶ na TV (ou o dono, no celular). Avaliar começar sozinho.
- **Site:** vmalab.com.br só entrega páginas HTML em endereços fixos (em 27/12/2026, qualquer outro arquivo dava 404). Para instalar no celular, ele precisa entregar os quatro arquivos listados no README. Sem eles, a página funciona igual, só não instala.

## Diário

### Rodada 1 — testes
- **Feito:** 21 testes em `testes/`, com broker MQTT local e player do YouTube falso. Cobrem sala e QR code, pedidos, recusas, busca, fila, nota e vídeos recusados. Rodam a cada pull request.
- **Testado:** os 21 passam. Três defeitos reintroduzidos de propósito (fila que trava, salas misturadas, chave vazando) foram pegos.
- **Não testado:** broker público real, reprodução real no YouTube, câmera de celular lendo o QR code na TV, microfone com voz de verdade.

### Rodada 2 — link do YouTube no celular
- **Feito:** o campo de procurar aceita link do YouTube (youtube.com, youtu.be, shorts, YouTube Music e o texto do Compartilhar). Mostra capa e título antes de pedir, avisa na hora se o vídeo não existe, é privado ou não toca fora do YouTube, e alerta quando o título não fala em karaokê. Usa o oEmbed oficial, sem chave e sem cota.
- **Testado:** 25 testes passam. Contra o YouTube real, um vídeo válido trouxe o título e um inexistente foi recusado.
- **Não testado:** colar em iPhone e Android de verdade. O oEmbed não informa bloqueio por país; nesse caso a TV só descobre ao tocar e procura outra versão.

### Rodada 3 — base de músicas
- **Feito:** base em `catalogo.json`, com cópia dentro da página da TV. Ferramenta para montar, conferir e buscar vídeos. 17 vídeos que não tocavam mais saíram da base. SQL do schema `karaoke` e da carga inicial em `banco/`.
- **Testado:** 31 testes passam. Os 61 vídeos restantes responderam no YouTube, com título da música certa. O SQL rodou duas vezes num PostgreSQL 16 temporário, sem duplicar e sem tocar em outro schema.
- **Não testado:** busca com a API real, por falta da chave; bloqueio por país dos 61 vídeos, que só a API informa; o SQL no banco da VPS.

### Rodada 4 — busca única no celular
- **Feito:** a base responde na hora e vem primeiro; o YouTube vem logo abaixo, com a capa de cada vídeo. A busca ignora acento, pontuação e ordem das palavras, e aceita erro de digitação e de som ("xalana", "bohemia rapsody"). O campo se limpa quando o pedido entra.
- **Testado:** 36 testes passam. Com 2.000 músicas, cada busca leva cerca de 10 ms no computador de teste.
- **Não testado:** celular antigo de verdade; busca real no YouTube, por falta da chave.
- **Decisão:** a busca no YouTube só dispara no botão ou no "ir" do teclado, porque cada uma gasta cota.

### Rodada 5 — controles da sala
- **Feito:** quem está na sala aparece na TV e no celular. Cada um tira e reordena os próprios pedidos. O dono, cadastrado por PIN, pausa, pula, muda o volume e mexe em toda a fila. Ninguém canta três seguidas se houver outra pessoa esperando (dá para desligar em Configurações). O celular assina o que manda, e a TV confere. Modo de teste interno com sala e PIN fixos. Lista de músicas encurtada, com "Ver mais".
- **Testado:** 46 testes passam, inclusive ordem copiada, alterada, sem assinatura e de outra sala.
- **Não testado:** volume e pausa no player real do YouTube. Em iPhone e iPad usados como TV, o sistema não deixa a página mudar o volume.
- **Decisão:** o revezamento olha o nome do cantor, não o celular, porque uma pessoa pode pedir por outras.

### Rodada 6 — conexão estável (parte sem troca de serviço)
- **Feito:** o pedido fica guardado no celular e é reenviado com o mesmo número até a TV responder, por até 10 minutos, com opção de desistir. A TV repete a resposta de um pedido já tratado, sem duplicar a música. Se a TV recarregar no meio de uma música, ela volta como a primeira da fila (até 2 horas depois). Celular e TV refazem a conexão assim que a rede ou a tela voltam. O celular mostra quando está sem conexão, e uma queda da TV menor que 3 segundos não esconde a fila. A TV pede ao aparelho para não apagar a tela.
- **Testado:** 54 testes passam. Desfazer as correções uma a uma (resposta repetida, música recuperada, reenvio) derruba os testes correspondentes.
- **Não testado:** broker de verdade, celular de verdade voltando da tela apagada, e se cada modelo de TV aceita manter a tela acesa.
- **Falta no item 7:** trocar o broker público. Hoje quem souber o código da sala consegue ler e publicar nela.

### Rodada 7 — tela da TV
- **Feito:** o Modo palco virou a tela padrão, com uma coluna fixa ao lado do vídeo: quem canta, QR code, sala e os três próximos. Nada fica sobre o player. Sem música, o player sai de vista e entra o convite com QR code grande e três passos. O botão "Músicas e fila" abre o painel, que mantém QR code e próximos presos no rodapé. Botões de tocar, pausar e pular na TV, teclas de tocar, pausar, avançar e voltar do controle, e setas que respeitam as listas que rolam. O QR code tem menos quadrados, para a câmera ler de mais longe.
- **Testado:** 62 testes passam. Em 1920x1080, 1366x768 e 1280x720: nenhuma letra do palco menor que 2,2% da altura, três próximos inteiros e nada sobre o player. Uma varredura só com as setas chega a todos os botões do palco, do painel e das configurações. O QR code é lido em todas as situações.
- **Não testado:** TV e controle de verdade, câmera de celular a 3 metros, e os códigos das teclas de cada marca (os de LG e Samsung vêm da documentação que conheço, sem aparelho para conferir).
- **Limite:** o painel "Músicas e fila" tem letra menor; ele é para quem opera de perto. De longe, a tela é a do palco.

### Rodada 8 — instalar no celular
- **Feito:** a página de pedidos pode ser instalada na tela do celular, com ícone próprio. No Android instalado, o Karaokê aparece no botão Compartilhar do YouTube e a música chega com título e capa. A página abre sem internet, com a última lista de músicas, e o pedido feito assim vai quando a rede volta. No iPhone, um botão explica o caminho.
- **Testado:** 68 testes passam. O Chromium não aponta erro no manifesto nem impedimento para instalar. Testado sem os arquivos novos no site (tudo funciona) e com eles (instalar, compartilhar, abrir sem rede, versão nova ganha da guardada, página da TV fora do alcance).
- **Não testado:** instalação e Compartilhar em celular de verdade, e o site entregando os arquivos novos.

### Rodada 9 — diversão
- **Nota mais justa.** A afinação era medida contra o lá 440 Hz, mas muita base é gravada um pouco acima ou abaixo. Agora vale o quanto as notas concordam entre si. Solo e introdução não contam contra quem canta (até 35% da música), trocar de nota não conta como tremor, e microfone baixo quase não pesa. O limiar da voz se ajusta sozinho ao barulho da sala; calibrar virou opcional.

  | Cantor simulado | Antes | Agora |
  |---|---|---|
  | Bom | 92 | 97 |
  | Bom, base 40 cents acima | 64 | 97 |
  | Bom, com 60 s de solo | 83 | 97 |
  | Mediano | 84 | 78 |
  | Fraco | 76 | 57 |
  | Notas ao acaso | 58 | 39 |

- **Dupla:** o celular aceita um segundo nome; a TV mostra os dois, e o revezamento conta cada um. Vozes misturadas contam como participação.
- **Favoritas:** estrela em cada música, guardadas só no celular. As do YouTube são conferidas de novo a cada 30 dias.
- **Noite:** ranking com a melhor nota de cada um (na TV parada, na tela da nota e no celular) e a lista de quem já cantou. A noite acaba depois de 6 horas sem ninguém cantar, e nada fica guardado além de 30 dias.
- **Testado:** 75 testes passam, com os cantores simulados passando pelo motor de verdade e a detecção de nota com menos de 5 cents de erro em som sintético.
- **Não testado:** voz e microfone de verdade, com música saindo na mesma sala. O app não conhece a melodia: ele mede firmeza e afinação, não se a nota é a da música.

### Rodada 10 — robô da base
- **`npm run base -- robo`**, agendado todo dia às 4h43 de Brasília em `.github/workflows/base.yml`:
  1. confere todos os vídeos guardados em lotes de 50 e tira os que morreram, não tocam fora do YouTube, estão bloqueados no Brasil ou têm restrição de idade;
  2. descobre canais de karaokê pelos vídeos que já estão na base (dois ou mais do mesmo canal) e lê a lista de envios deles, continuando de onde parou;
  3. aceita só título em que dá para separar música e artista conhecido (`ferramentas/artistas.json`, que também dá o estilo). Na dúvida, fica de fora;
  4. preenche primeiro as músicas sem vídeo, junta versões repetidas como reserva e busca no máximo 10 por dia o que faltar.
- **Cota:** até 3.000 das 10.000 unidades por dia, para sobrar para as buscas das TVs. Se acabar no meio, nada se perde e continua no dia seguinte.
- **Segurança da base:** se mais de 30% dos vídeos vierem como mortos de uma vez, nada é alterado. O robô só grava se todos os testes passarem.
- **Estilos separados:** "Rock e pop" e "Forró e MPB" viraram Rock, Pop, Forró e MPB. Gospel e Infantil aparecem quando tiverem música.
- **Testado:** 83 testes passam. A suíte inteira também passou com uma base de 2.000 músicas de mentira (busca em 15 ms, página da TV com 200 KB).
- **Não testado:** API real, por falta da chave; quantas músicas os canais de verdade rendem; o agendamento, que só vale no branch principal.
- **Limite conhecido:** vídeo que morre sai do `catalogo.json`, mas a carga do banco não o desativa lá. Resolver quando o app ler o banco.

### Rodada 11 — app para Android TV e Google TV
- **App em `android/`:** abre a página da TV em tela cheia, sem biblioteca extra. Aparece na tela inicial, não deixa a TV apagar, avisa quando falta internet e volta sozinho, pede permissão para o microfone e não abre outra página. Voltar fecha o que estiver aberto; dois toques saem.
- **Provado num emulador de Android TV (Android 14)** a cada mudança no app ou na página, no GitHub Actions: tudo o que está acima, senha pelo teclado da TV, setas e OK, teclas de mídia, fila que sobrevive a fechar o app, e nenhuma quebra.
- **Tamanho de tela de verdade:** a TV informa 960x540 à página, e os testes só iam de 1280x720 para cima. Esse tamanho entrou nos testes e revelou um defeito: numa TV com letra mais larga, o código da sala não cabia. Corrigido.
- **Vídeos:** os 61 da base foram aceitos pelo player oficial, sem erro de incorporação. No servidor do GitHub, o YouTube recusou (erro 150) tanto o app quanto um Chrome comum.
- **Testado:** 84 testes das páginas e a prova do app passam.
- **Não testado:** vídeo tocando até o fim dentro do app, TV e controle de verdade, microfone de verdade.
- **Falta para a loja:** chave de assinatura própria, conta de desenvolvedor e aprovação do dono do projeto.
- **O Android pode encerrar o app** se o Google Play Services se atualizar com ele aberto. Ao abrir de novo, a fila continua.

## Loop encerrado em 27/12/2026
Os itens abertos (3, 4 e 7) dependem da chave do YouTube, do Supabase da VPS e da junção do pull request.
