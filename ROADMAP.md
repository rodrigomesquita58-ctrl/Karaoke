# Roteiro

Objetivo: uma pessoa abre a sala no celular, no notebook ou na TV; os convidados entram pelo próprio celular, com QR code ou código, sem instalar nada nem criar conta. Eles escolhem músicas da base, buscam no YouTube ou colam um link, e tudo cai na mesma fila. Quem nunca usou pede uma música em menos de 30 segundos.

## Lista, em ordem

- [x] 1. **Testes no repositório:** fluxo celular → TV com broker e player falsos, com um comando e no GitHub Actions.
- [ ] 2. **Colar link do YouTube no celular:** youtube.com, youtu.be, shorts e o link do botão Compartilhar; título e capa antes de pedir; aviso na hora se o vídeo não puder tocar no app.
- [ ] 3. **Base em arquivo próprio (`catalogo.json`):** música, artista, estilo, idioma, vídeos em ordem de preferência e data da verificação. Migrar as 92 músicas e achar vídeo para as 62 que não têm. *Depende da chave do YouTube para achar e conferir vídeos.*
- [ ] 4. **Robô diário da base:** procura karaokês, confere se existe, se toca fora do YouTube e no Brasil, remove repetidos, troca vídeos mortos. Meta: 500 músicas, depois 2.000. *Depende da chave do YouTube.*
- [ ] 5. **Busca única no celular:** primeiro a base, tolerando acento e erro de digitação; depois o YouTube.
- [ ] 6. **Sala:** quem está conectado, remover ou reordenar o próprio pedido, revezamento, e dono da sala com pausar, pular, remover e volume.
- [ ] 7. **Conexão estável:** reconectar sozinho, não perder a fila, e trocar o broker público por um serviço com controle de acesso. *A troca de serviço depende de aprovação.*
- [ ] 8. **Tela da TV:** legível a 3 metros, próximos cantores e QR code sempre visíveis, uso completo pelo controle remoto.
- [ ] 9. **Instalável no celular (PWA)** e, por último, app para Android TV / Google TV.
- [ ] 10. **Diversão:** nota mais justa, dueto, favoritos, histórico da festa e ranking da noite.

## Regras

- Só a API e o player oficiais do YouTube. Não baixar vídeo nem áudio, não extrair dados das páginas, não cobrir o player nem os anúncios, revalidar a cada 30 dias os dados guardados.
- Economizar a cota: ler playlists de canais e verificar vídeos em lote antes de fazer buscas.
- A chave do YouTube nunca entra no código, no commit nem no log.
- Só entra na base vídeo que a API confirmou.
- Nome, visual e textos próprios.
- Não enfraquecer nem apagar teste para passar.
- Pedir aprovação antes de juntar o pull request, publicar no site, criar serviço pago ou banco de dados, ou publicar em loja.

## Diário

### Rodada 1 — testes
- **Feito:** 21 testes em `testes/`, com broker MQTT local e player do YouTube falso. Cobrem sala e QR code, pedidos, recusas, busca, fila, nota e vídeos recusados. Rodam a cada pull request.
- **Testado:** os 21 passam. Três defeitos reintroduzidos de propósito (fila que trava, salas misturadas, chave vazando) foram pegos.
- **Não testado:** broker público real, reprodução real no YouTube, câmera de celular lendo o QR code na TV, microfone com voz de verdade.
