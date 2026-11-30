# Sons do sel

Os sons curtos da interface ficam em `files/`, nesta pasta. **Essa pasta não vai para o
repositório** (está no `.gitignore`): os sons foram gerados no ElevenLabs num plano gratuito, cuja
licença não permite publicá-los num repositório público. Cada máquina que compila o sel coloca os
seus arquivos ali; o build empacota o que encontrar. Sem arquivos, o sel fica em silêncio.

## Nomes

`<evento>-<n>.mp3` (também `.ogg` ou `.wav`), com `n` a partir de 1. Cada evento pode ter quantas
variantes quiser; a cada vez toca uma delas ao acaso, nunca a mesma duas vezes seguidas.

| Evento   | Quando toca                                                    |
|----------|----------------------------------------------------------------|
| `done`   | uma tarefa ou linha marcada como feita                          |
| `delete` | um bloco, uma nota ou uma linha vai para a lixeira              |
| `sync`   | uma sincronização terminou bem e trouxe ou levou alguma coisa   |
| `add`    | uma linha, um item ou uma nota nova                             |
| `drop`   | um arrastar e soltar terminou                                   |
| `error`  | um erro apareceu                                                |

Exemplo: `done-1.mp3`, `done-2.mp3`, `delete-1.mp3`, `sync-1.mp3`, `add-1.mp3`, `drop-1.mp3`,
`error-1.mp3`.

Nada toca ao digitar, rolar, abrir notas ou trocar de visão. Os sons só tocam com **Ajustes →
Geral → Sons** ligado (desligado por padrão), em volume baixo.
