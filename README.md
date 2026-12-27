# Karaokê

- `karaoke.html`: tela da TV ou notebook (vídeo, nota ao vivo, fila e ranking). Publicada em https://vmalab.com.br/karaoke
- `karaokefila.html`: página do celular para pedir música. Publicada em https://vmalab.com.br/karaokefila

As duas páginas mudam juntas: publique sempre `karaoke.html` e `karaokefila.html` da mesma versão.

## O que publicar
| Arquivo | Endereço no site | Tipo (`content-type`) |
|---|---|---|
| `karaoke.html` | `/karaoke` | `text/html` |
| `karaokefila.html` | `/karaokefila` | `text/html` |
| `karaokefila.webmanifest` | `/karaokefila.webmanifest` | `application/manifest+json` |
| `karaokefila-sw.js` | `/karaokefila-sw.js` | `text/javascript` |
| `karaokefila-192.png` | `/karaokefila-192.png` | `image/png` |
| `karaokefila-512.png` | `/karaokefila-512.png` | `image/png` |

As duas páginas vão sempre juntas. Os outros quatro são opcionais: servem para instalar no celular, receber músicas pelo botão Compartilhar do YouTube e abrir sem internet. O endereço e o tipo precisam ser exatamente esses.

## Modo de teste interno
Hoje está **ligado**: a sala é sempre 123456, sem precisar digitar código, e o PIN de dono é sempre 1234. Qualquer pessoa com o endereço entra e controla a sala. Antes de abrir ao público, troque `TESTE_INTERNO` para `false` em `karaoke.html` e `karaokefila.html`; aí a sala e o PIN voltam a ser sorteados.

## Como funciona
- As duas páginas se falam pelo broker MQTT público `broker.emqx.io`.
- Cada TV tem uma **sala** com um código de 6 letras e números, sorteado na primeira vez e guardado no navegador dela. O QR code já leva o código; quem digita o endereço à mão informa o código que aparece na TV, embaixo do QR code. Em **Configurações**, "Trocar sala" sorteia outro código, e quem tinha o antigo deixa de alcançar a TV.
- O dono da sala pausa, pula, muda o volume e mexe na fila pelo celular, depois de digitar um PIN. Os outros só mexem nos próprios pedidos. Cada celular assina o que manda, com uma chave guardada nele, e a TV confere.
- Se a internet cair, o pedido fica guardado no celular e entra sozinho quando ela voltar, sem repetir. Se a TV recarregar, a fila continua e a música interrompida volta em primeiro.
- A TV abre no **palco**: vídeo, QR code, quem canta e os três próximos, com letra para ler de longe. O botão **Músicas e fila** abre o painel para escolher por ali. Tudo funciona com as setas, OK e Voltar do controle.
- Dá para cantar em dupla, guardar favoritas no celular e ver o ranking da noite na TV e no celular. A noite acaba depois de 6 horas sem ninguém cantar.
- O catálogo de músicas fica em `catalogo.json`, e uma cópia vai dentro de `karaoke.html`. A TV envia a lista para o celular.
- A TV avisa no tópico `/tv` quando está aberta. Se ela fechar ou cair, o broker avisa por ela, e o celular mostra que a TV está fechada em vez da fila antiga.
- A TV recusa na hora, com o motivo, o pedido que ela não consegue tocar (música sem vídeo fixo e TV sem a chave, ou fila cheia).
- Quando o vídeo acaba sem nota para mostrar (microfone desligado ou menos de 20 segundos cantados), a próxima da fila começa sozinha.
- Vídeo que o YouTube recusa tocar fica de fora por 3 dias e depois volta a ser tentado. Em **Configurações**, "Liberar vídeos recusados" libera todos na hora.
- A busca do celular olha primeiro a base, aceitando erro de digitação, e só vai ao YouTube quando a pessoa pede.
- No celular, o campo de procurar também aceita link do YouTube. O título e a permissão para tocar vêm do oEmbed oficial, sem usar a chave.
- A busca usa a YouTube Data API. A chave é colada em **Configurações** e fica só no navegador. Não coloque a chave no código.

## Limites conhecidos
- A senha de entrada está no próprio HTML, então não protege de quem lê o código.
- O código da sala afasta quem só conhece o endereço, mas o broker é público e sem senha: quem conseguir escutar todos os tópicos dele ainda acha a sala. Proteção de verdade pede um broker próprio, com login.

## Pendências
- Envio do celular para a TV funciona em teste local com broker de teste, mas ainda não foi confirmado em uso real, no `broker.emqx.io`.
- Falha de reprodução relatada em 24/12, sem causa confirmada. A lista de vídeos recusados, que antes era permanente, é uma causa possível.

## App para Android TV e Google TV
A pasta `android/` tem um app que abre https://vmalab.com.br/karaoke em tela cheia. Toda a lógica fica na página: publicar a página nova atualiza o app, sem reinstalar. Ele cuida só do que o navegador da TV não faz:
- aparece na tela inicial da TV e não deixa a TV apagar;
- Voltar fecha o que estiver aberto; para sair, são dois toques;
- sem internet, avisa e tenta de novo sozinho;
- o microfone só liga depois que a pessoa permite;
- não abre nenhuma outra página.

O GitHub Actions monta o app e o testa num emulador de Android TV a cada mudança (`.github/workflows/android.yml`). Para instalar:
1. Na aba Actions, abra a última execução de "App de TV" e baixe `karaoke-tv` em Artifacts.
2. Tire o `karaoke-tv.apk` do zip e passe para a TV por pendrive ou por um app de envio de arquivos.
3. Abra o arquivo na TV e permita instalar de fonte desconhecida.

Esse APK é de teste. Cada execução assina com uma chave diferente, então desinstale o antigo antes de instalar outro. A TV precisa do Android 6 ou mais novo e do "Android System WebView" versão 85 ou mais nova.

## Base de músicas
Depois de editar `catalogo.json`, copie a base para a página da TV:

```bash
npm run base -- montar
```

Para tirar vídeos que não existem mais ou não tocam fora do YouTube (não usa a chave):

```bash
npm run base -- conferir
```

Para procurar vídeo para as músicas que não têm, com a chave na variável `YOUTUBE_API_KEY`:

```bash
npm run base -- buscar
```

### Robô diário
`.github/workflows/base.yml` roda todo dia às 4h43 de Brasília, depois que estiver no branch principal. Ele confere os vídeos, acrescenta músicas dos canais de karaokê que já aparecem na base e, se os testes passarem, grava o resultado direto no branch principal. Não publica no site: para a TV ganhar as músicas novas, publique `karaoke.html` de novo.

Ele precisa do segredo `YOUTUBE_API_KEY` no GitHub (Settings → Secrets and variables → Actions). Sem o segredo, só tira os vídeos que morreram. Para rodar à mão:

```bash
npm run base -- robo
```

Só entram músicas dos artistas de `ferramentas/artistas.json`, que também define o estilo. Para o robô aceitar um artista novo, acrescente o nome lá.

## Banco de dados
`banco/001_schema.sql` cria o schema `karaoke` (Supabase ou PostgreSQL 13 ou mais novo), e `banco/002_musicas.sql` carrega as músicas. Os dois podem rodar mais de uma vez, não apagam nada e não mexem em outros schemas. No Supabase, o app só lê e só a chave `service_role` grava. O app ainda não lê o banco. Depois de mudar `catalogo.json`, refaça a carga:

```bash
npm run base -- sql
```

## Testes
Precisa do Node 22. Na primeira vez:

```bash
npm install
```

```bash
npx playwright install chromium
```

Depois, para rodar tudo:

```bash
npm test
```

Os testes abrem as duas páginas num navegador com um broker e um player do YouTube falsos, sem acessar a internet. O que falta fazer no app está em [ROADMAP.md](ROADMAP.md).
