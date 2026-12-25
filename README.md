# Karaokê

- `karaoke.html`: tela da TV ou notebook (vídeo, nota ao vivo, fila e ranking). Publicada em https://vmalab.com.br/karaoke
- `karaokefila.html`: página do celular para pedir música. Publicada em https://vmalab.com.br/karaokefila

## Como funciona
- As duas páginas se falam pelo broker MQTT público `broker.emqx.io`.
- A busca usa a YouTube Data API. A chave é colada em **Configurações** e fica só no navegador. Não coloque a chave no código.
- A senha de entrada está no próprio HTML, então não protege de quem lê o código.

## Pendências
- Envio do celular para a TV ainda não confirmado em uso real.
- Falha de reprodução relatada em 24/12, sem causa confirmada.
