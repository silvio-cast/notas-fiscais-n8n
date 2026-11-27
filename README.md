# n8n Notas Fiscais

Automação que busca notas fiscais no Gmail, lê os dados (XML direto ou PDF com IA), salva os arquivos
no Google Drive organizados em pastas de ano/mês e grava tudo num `notas.json`. Um painel em React
mostra as notas por mês e permite marcar faturas como pagas.

> Projeto final da disciplina **Automação e Programabilidade em Redes**, do curso de Análise e
> Desenvolvimento de Sistemas da UniSENAC Pelotas.

## 1. Sobre o projeto e problema resolvido

**A dor:** as notas fiscais e faturas (internet, gás, compras online) chegavam espalhadas pelo e-mail.
Para achar uma nota antiga era preciso pesquisar na caixa de entrada, baixar o anexo e abrir o PDF.
Também não havia um lugar único para ver o que já foi pago e o que ainda vence no mês.

**O ganho:**

- Nenhuma nota se perde: todo dia o n8n procura notas novas sozinho.
- Os arquivos ficam organizados no Drive (`Notas Fiscais/2026/04 - Abril/...`), sem baixar nada na mão.
- Os dados ficam estruturados (emitente, produto, valor, emissão e vencimento) num JSON.
- O painel mostra o total por mês, as faturas a pagar e as vencidas, e permite marcar uma fatura como paga.
- Duplicados são barrados automaticamente: o mesmo PDF reenviado, a mesma fatura em outro e-mail, etc.

## 2. Arquitetura e fluxo de funcionamento

```
          GATILHO                         PROCESSAMENTO                          SAÍDA
┌────────────────────┐   ┌──────────────────────────────────────┐   ┌─────────────────────────┐
│ Gmail (todo dia    │──►│ n8n: separa anexos → lê XML ou texto │──►│ Google Drive (Ano/Mês)  │
│ 12:07) ou gatilho  │   │ do PDF → IA (OpenRouter) extrai os   │──►│ notas-fiscais/notas.json│
│ manual (antigas)   │   │ dados → valida → remove duplicados   │──►│ Gmail: marcador         │
└────────────────────┘   └──────────────────────────────────────┘   │ "nf-processada"         │
                                                                    └───────────┬─────────────┘
┌────────────────────┐   ┌──────────────────────────────────────┐               │
│ Painel React       │◄─►│ n8n: webhooks /api/notas (ler, pagar,│◄──────────────┘
│ (localhost:8080)   │   │ ignorar, juntar)                     │
└────────────────────┘   └──────────────────────────────────────┘
          Qualquer erro em um fluxo ──► Error Trigger ──► e-mail de alerta
```

![Fluxo principal no n8n](docs/fluxo-principal.png)

### Fluxo principal

Todo dia às 12:07 o fluxo procura e-mails com anexo XML ou PDF de nota fiscal que ainda não têm o
marcador `nf-processada`. Cada anexo passa por estas etapas:

1. **XML (NF-e/NFS-e):** os dados são lidos direto do arquivo. **PDF:** o fluxo extrai o texto e pede
   para a IA devolver um JSON com os dados.
2. Descarta o que não é nota fiscal (por exemplo, um aviso de "fatura disponível").
3. Cria as pastas `Ano/Mês` no Drive, se ainda não existirem, e envia o arquivo. Pula o arquivo se a
   pasta já tiver um com o mesmo nome e tamanho.
4. Atualiza o `notas.json` com as travas de duplicado:
   - uma chave de acesso de 44 dígitos diferente é sempre uma nota diferente;
   - fora isso, se 3 de 4 campos baterem (emitente, emissão, vencimento e total), é a mesma conta.
5. Marca o e-mail com o marcador `nf-processada`.

Para importar notas antigas, rode na mão o gatilho **"Buscar notas antigas (rodar na mão)"**.

### API do painel

São webhooks que o painel chama via `/api` (o nginx repassa para `/webhook` do n8n):

| Método | Caminho | Ação |
|---|---|---|
| GET | `/api/notas` | Devolve o `notas.json` |
| POST | `/api/notas/pagar` | `{ nota, pago }`: marca ou desmarca o pagamento |
| POST | `/api/notas/acao` | `{ acao: "ignorar", nota, ignorar }` ou `{ acao: "juntar", manter, remover }` |

### Tratamento de erros e resiliência

- **Error Trigger:** o fluxo "Alerta de erro – Notas fiscais" manda um e-mail com o fluxo, o nó, a
  mensagem e uma dica de solução (token vencido 401, sem crédito 402, rede/5xx). O envio tenta 3 vezes.
- **Leitura do PDF, IA e marcador do Gmail:** usam *continue on error*, para que uma nota com problema
  não derrube a rodada inteira. Já uma falha no Drive para a rodada e dispara o e-mail de alerta.
- **Sem IA:** se a IA falhar, o PDF é salvo assim mesmo e os dados ficam marcados para conferência.
- **JSON corrompido ou ausente:** o fluxo recomeça de um arquivo vazio em vez de quebrar.

## 3. Tecnologias e APIs utilizadas

| Camada | Tecnologia |
|---|---|
| Orquestração | **n8n** 2.46.6 (fluxos, Code nodes em JavaScript, Webhooks, Error Trigger) |
| Containers | **Docker** e **Docker Compose** |
| E-mail | **Gmail API** (OAuth2): busca, download de anexos e marcadores |
| Armazenamento | **Google Drive API v3** (OAuth2): pastas e upload |
| IA | **OpenRouter** (API compatível com OpenAI, `openai/gpt-4o-mini`), com autenticação Bearer Token |
| Front-end | **React 19** + **Vite 7**, servido por **nginx** (proxy reverso `/api` → n8n) |
| Formatos e protocolos | HTTP/REST, JSON, XML (NF-e/NFS-e), OAuth 2.0 |

## 4. Pré-requisitos e como executar

### Pré-requisitos

- Docker e Docker Compose
- Conta Google (Gmail + Drive) e um projeto no Google Cloud com as APIs do Gmail e do Drive ativadas
  e um cliente OAuth
- Chave de API do [OpenRouter](https://openrouter.ai)

Guia detalhado, com solução de problemas: [COMO-RODAR.md](COMO-RODAR.md).

### O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `docker-compose.yml` | Sobe o n8n (porta 5678) e o painel (porta 8080) |
| `.env.example` | Lista das variáveis e credenciais necessárias |
| `fluxos/Notas fiscais do e-mail → Drive (ano_mês) + JSON.json` | Fluxo principal: Gmail → IA → Drive → `notas.json` |
| `fluxos/Painel de notas – API (webhooks).json` | Webhooks do painel: listar, pagar, ignorar e juntar |
| `fluxos/Alerta de erro – Notas fiscais.json` | Manda um e-mail quando algum fluxo dá erro |
| `painel/` | Painel React + Vite (ver [painel/README.md](painel/README.md)) |
| `notas-fiscais/` | Onde fica o `notas.json` (fora do git, porque são dados pessoais) |

### Passo a passo

1. Clone o repositório e copie o arquivo de exemplo:

   ```bash
   git clone https://github.com/silvio-cast/notas-fiscais-n8n.git
   cd notas-fiscais-n8n
   cp .env.example .env
   mkdir -p notas-fiscais
   ```

2. Suba os containers:

   ```bash
   docker compose up -d --build
   ```

   - n8n: http://localhost:5678
   - Painel: http://localhost:8080

3. No n8n, importe os três arquivos `.json` da pasta `fluxos/` (`Workflows → Import from File`).

4. Crie as credenciais **no gerenciador de credenciais do n8n**. Nenhuma chave fica no código ou nos
   JSON exportados. Depois, ligue cada credencial aos nós:
   - Ao criar o cliente OAuth no Google Cloud, use o redirecionamento
     `http://localhost:5678/rest/oauth2-credential/callback` e adicione seu e-mail como usuário de teste.
   - **Gmail OAuth2:** nós "Gmail – …" (nos fluxos principal e de alerta).
   - **Google Drive OAuth2:** nós "Google Drive – …" e "Pasta do ano/mês – …".
   - **Header Auth** para o OpenRouter: nome `Authorization`, valor `Bearer SUA_CHAVE`, no nó
     "IA – ler a nota (OpenRouter)".

5. No nó **Configuração** do fluxo principal, ajuste:
   - `PASTA_RAIZ_ID`: troque `COLE_AQUI_O_ID_DA_SUA_PASTA` pelo ID da **sua** pasta "Notas Fiscais" no Drive (o código depois de `/folders/` na URL).
   - `MODELO_IA`: o modelo do OpenRouter (o padrão é `openai/gpt-4o-mini`).

6. No Gmail, crie o marcador `nf-processada` e selecione-o no nó "Gmail – marcar como processado".

7. No fluxo de alerta, troque o destinatário do nó "Gmail – enviar alerta" pelo seu e-mail. Depois, em
   cada fluxo, vá em `Settings → Error Workflow` e escolha "Alerta de erro – Notas fiscais".

8. Publique (ative) os fluxos principal e da API.

### Desenvolver o painel sem o n8n

```bash
cd painel
npm install
npm run dev:mock   # usa public/mock-notas.json
```

## 5. Demonstração (resultados)

| | |
|---|---|
| **Painel com as notas do mês** ![Painel](docs/painel.png) | **Pastas criadas no Drive** ![Drive](docs/drive-pastas.png) |
| **Execução do fluxo no n8n** ![Execução](docs/execucao-n8n.png) | **E-mail de alerta de erro** ![Alerta](docs/alerta-erro.png) |

Exemplo de registro no `notas.json` (com dados fictícios):

```json
{
  "2026": {
    "04": [
      {
        "produto": "Internet fibra 500 Mb",
        "valor": 99.9,
        "data": "2026-04-18",
        "vencimento": "2026-04-28",
        "emitente": "PROVEDOR EXEMPLO LTDA",
        "categoria": "fatura",
        "pago": true,
        "pagoEm": "2026-04-25"
      }
    ]
  }
}
```

## 6. Melhorias futuras (roadmap)

- [ ] **Lembrete de vencimento:** avisar no Telegram ou por e-mail 3 dias antes de uma fatura vencer.
- [ ] **Banco de dados:** trocar o `notas.json` por PostgreSQL, com histórico e consultas por período.
- [ ] **OCR para PDF escaneado:** ler notas que vêm como imagem, sem texto no PDF.

## Segurança

- Todas as chaves e tokens ficam no gerenciador de credenciais do n8n. Os fluxos exportados neste
  repositório não contêm segredos.
- `.env`, `notas-fiscais/` e `notas.json` estão no `.gitignore`.