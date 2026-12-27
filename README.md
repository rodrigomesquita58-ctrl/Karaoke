# Karaokê

- `karaoke.html`: tela da TV ou notebook (vídeo, nota ao vivo, fila e ranking). Publicada em https://vmalab.com.br/karaoke
- `karaokefila.html`: página do celular para pedir música. Publicada em https://vmalab.com.br/karaokefila

## Como funciona
- As duas páginas se falam pelo broker MQTT público `broker.emqx.io`.
- A busca usa a YouTube Data API. A chave é colada em **Configurações** e fica só no navegador. Não coloque a chave no código.
- A senha de entrada está no próprio HTML, então não protege de quem lê o código.
- A TV avisa no tópico `/tv` quando está aberta. Se ela fechar ou cair, o broker avisa por ela, e o celular mostra que a TV está fechada em vez da fila antiga.
- A TV recusa na hora, com o motivo, o pedido que ela não consegue tocar (música sem vídeo fixo e TV sem a chave, ou fila cheia).
- Quando o vídeo acaba sem nota para mostrar (microfone desligado ou menos de 20 segundos cantados), a próxima da fila começa sozinha.
- As duas páginas mudam juntas: publique sempre `karaoke.html` e `karaokefila.html` da mesma versão.

## Pendências
- Envio do celular para a TV funciona em teste local com broker de teste, mas ainda não foi confirmado em uso real, no `broker.emqx.io`.
- Falha de reprodução relatada em 24/12, sem causa confirmada.
