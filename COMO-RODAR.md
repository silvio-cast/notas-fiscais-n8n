# Como rodar localmente e como o fluxo funciona

Guia detalhado. O [README.md](README.md) é a visão geral do projeto; este arquivo é o passo a passo.

## 1. O que são as peças

| Peça | O que faz | Onde roda |
|---|---|---|
| **n8n** | Executa as automações (fluxos). Lê Gmail, chama IA, grava no Drive, grava `notas.json` | Container Docker, porta 5678 |
| **Painel (React + nginx)** | Tela web que mostra as notas e marca como paga | Container Docker, porta 8080 |
| **`notas-fiscais/notas.json`** | "Banco de dados" do projeto. Um arquivo JSON | Pasta local, montada dentro do container do n8n |
| **Gmail / Drive / OpenRouter** | Serviços externos (e-mail, arquivos, IA) | Nuvem |

Importante: o painel **não lê o arquivo direto**. Ele pergunta ao n8n via webhook, e o n8n lê/grava o `notas.json`.

## 2. Três jeitos de rodar (do mais simples ao completo)

### Opção A. Só ver o painel com dados de exemplo (sem Docker, sem Google, sem IA)

Precisa só de Node.js (você tem o v24).

```bash
cd painel
npm install
npm run dev:mock
```

Abra http://localhost:5173. Os dados vêm de `painel/public/mock-notas.json`.
Marcar como paga **não salva** nada nesse modo (a função devolve `{ ok: true }` sem chamar ninguém).

### Opção B. Projeto completo com Docker (recomendado)

**Falta instalar o Docker na sua máquina** (`docker: comando não encontrado`). Instale:

```bash
# Ubuntu/Debian/Pop!_OS
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER   # depois faça logout/login
```

Depois, na raiz do projeto:

```bash
cp .env.example .env            # portas e fuso; pode deixar como está
mkdir -p notas-fiscais          # pasta do notas.json (está no .gitignore)
docker compose up -d --build
```

- n8n: http://localhost:5678 (na primeira vez pede para criar uma conta local de dono)
- Painel: http://localhost:8080

Comandos úteis:

```bash
docker compose logs -f n8n      # ver logs do n8n
docker compose ps               # ver o que está rodando
docker compose down             # parar (os dados do n8n ficam no volume n8n_dados)
docker compose down -v          # parar E apagar workflows/credenciais do n8n
```

Neste ponto o painel abre, mas mostra erro: os fluxos ainda não existem no n8n. Continue na seção 3.

### Opção C. Painel em modo dev ligado ao n8n do Docker

Sobe só o n8n no Docker e o painel com hot reload:

```bash
docker compose up -d n8n
cd painel && npm install && npm run dev   # http://localhost:5173, /api vai para localhost:5678/webhook
```

## 3. Configurar o n8n (obrigatório para dados reais)

### 3.1 Importar os 3 fluxos

No n8n: **Workflows → ⋯ → Import from File**, e importe os arquivos da pasta [fluxos/](fluxos/):

1. `Notas fiscais do e-mail → Drive (ano_mês) + JSON.json` (principal)
2. `Painel de notas – API (webhooks).json` (API do painel)
3. `Alerta de erro – Notas fiscais.json` (e-mail de erro)

### 3.2 Criar as credenciais

Menu **Credentials → Create**. Nenhuma chave está no repositório.

| Credencial | Tipo no n8n | Usada em |
|---|---|---|
| Gmail | *Gmail OAuth2 API* | Gatilho Gmail, "Gmail – marcar como processado", "Gmail – enviar alerta" |
| Google Drive | *Google Drive OAuth2 API* | "Google Drive – salvar nota", "Pasta do ano/mês" |
| OpenRouter | *Header Auth* (nome `Authorization`, valor `Bearer SUA_CHAVE`) | "IA – ler a nota (OpenRouter)" |

Para o OAuth do Google:
1. Em https://console.cloud.google.com crie um projeto.
2. Ative **Gmail API** e **Google Drive API**.
3. Crie um **OAuth Client ID** (tipo Web application).
4. Redirect URI: `http://localhost:5678/rest/oauth2-credential/callback`.
5. Na tela de consentimento, adicione seu e-mail como usuário de teste.
6. Cole Client ID e Secret na credencial do n8n e clique em conectar.

Chave do OpenRouter: https://openrouter.ai (precisa de crédito; `gpt-4o-mini` é barato).

Depois abra cada nó que usa credencial e selecione a sua.

### 3.3 Ajustar o nó "Configuração" (fluxo principal)

- `PASTA_RAIZ_ID`: **troque pelo ID da sua pasta** "Notas Fiscais" no Drive. Crie a pasta, abra, copie o código depois de `/folders/` na URL. O valor atual no JSON é de outra pessoa.
- `ARQUIVO_JSON`: deixe `/home/node/.n8n-files/notas-fiscais/notas.json` (caminho dentro do container).
- `MODELO_IA`: `openai/gpt-4o-mini`.

### 3.4 Gmail

- Crie o marcador (label) `nf-processada`.
- No nó "Gmail – marcar como processado", selecione esse marcador.

### 3.5 Alerta de erro

- No nó "Gmail – enviar alerta", troque o destinatário pelo seu e-mail.
- Em cada fluxo: **Settings → Error Workflow →** "Alerta de erro – Notas fiscais".

### 3.6 Publicar

Ative (toggle **Active/Publish**) o fluxo principal e o da API. Webhooks só respondem em `/webhook/...` quando o fluxo está ativo.

### 3.7 Testar

- Abra o fluxo principal e clique em **"Buscar notas antigas (rodar na mão)" → Execute** para importar notas já existentes na caixa.
- Confira: arquivos no Drive em `Ano/Mês`, `notas-fiscais/notas.json` criado, painel em http://localhost:8080 mostrando as notas.
- Teste a API: `curl http://localhost:8080/api/notas`

## 4. O fluxo, passo a passo

### 4.1 Fluxo principal ("Notas fiscais do e-mail → Drive")

Dois gatilhos entram no mesmo caminho:

- **Gmail – e-mail com nota fiscal**: roda todo dia às **12:07**. Busca e-mails com anexo XML, ou PDF com palavras como "nota fiscal", NFe, NFS-e, DANFE, cupom fiscal, e **sem** o marcador `nf-processada`. Baixa os anexos.
- **Buscar notas antigas (rodar na mão)**: gatilho manual. Mesma busca, mas **sem** excluir os já processados, para importar histórico. A trava de duplicado evita repetir.

Etapas:

1. **Configuração**: Code node que injeta `cfg` (pasta raiz, caminho do JSON, modelo) em cada item.
2. **Separar anexos**: transforma 1 e-mail com N anexos em N itens.
3. **Um anexo por vez** (Split in Batches): processa um por vez. Todo caminho volta aqui para puxar o próximo.
4. **Precisa ler o PDF?**
   - XML: pula a IA, dados lidos direto do arquivo (NF-e/NFS-e).
   - PDF: **Ler texto do PDF** → **Preparar pergunta à IA** (corta em `MAX_TEXTO_PDF` = 12000 caracteres) → **Tem texto para a IA?**
     - Sim: **IA – ler a nota (OpenRouter)** devolve JSON (emitente, produto, valor, emissão, vencimento, categoria).
     - Não (PDF escaneado, sem texto): segue sem IA, marcado para conferência.
   - Falha da IA não derruba a rodada (*continue on error*): o PDF é salvo e os dados ficam para conferir.
5. **Dados do PDF** → **É nota fiscal?**: descarta o que não é nota (ex.: "sua fatura está disponível"). Descartado volta para o próximo anexo.
6. **Dados da nota**: normaliza (ano, mês, nome do arquivo).
7. **Pastas no Drive** (chamadas HTTP à API do Drive):
   - **Pasta do ano – buscar** → existe? senão **criar** → **ID da pasta do ano**
   - **Pasta do mês – buscar** → existe? senão **criar** → **ID da pasta do mês**
   - Resultado: `Notas Fiscais/2026/04 - Abril/`.
8. **Arquivos do mês** → **Já está no Drive?** → **Arquivo novo?**: se já existe arquivo com mesmo nome e tamanho, pula o upload.
9. **Arquivo para enviar** → **Google Drive – salvar nota**: upload.
10. **Ler JSON das notas** → **Atualizar JSON** → **JSON para arquivo** → **Gravar JSON das notas**:
    - Se `notas.json` não existe ou está corrompido, recomeça vazio.
    - Trava de duplicado: chave de acesso de 44 dígitos diferente = nota diferente. Sem chave, se **3 de 4** campos (emitente, emissão, vencimento, total) baterem, é a mesma conta e não duplica.
    - Estrutura gravada: `{ "2026": { "04": [ {nota}, ... ] } }`.
11. **E-mails processados** → **Gmail – marcar como processado**: põe `nf-processada` no e-mail para a busca diária não pegar de novo.

### 4.2 Fluxo da API do painel ("Painel de notas – API")

Três webhooks, cada um lê o `notas.json`, faz algo e responde:

| Webhook | Cadeia de nós | Faz |
|---|---|---|
| `GET /webhook/notas` | Ler notas.json → Montar resposta → Responder lista | Devolve `{ dados, lidoEm }` |
| `POST /webhook/notas/pagar` | Ler → Atualizar pagamento → JSON para arquivo → Gravar → Responder | Corpo `{ nota, pago }`. Grava `pago` e `pagoEm` |
| `POST /webhook/notas/acao` | Ler → Aplicar ação → JSON para arquivo → Gravar → Responder | `ignorar` (esconde nota) ou `juntar` (une duplicadas manualmente) |

### 4.3 Fluxo de alerta de erro

**Quando um fluxo der erro** (Error Trigger) → **Montar alerta** (fluxo, nó, mensagem, dica: 401 token vencido, 402 sem crédito, 5xx rede) → **Gmail – enviar alerta** (3 tentativas).

## 5. Como o painel conversa com o n8n

```
Navegador ──► http://localhost:8080/api/notas
                    │  nginx (container painel)
                    │  location /api/  →  proxy_pass http://n8n:5678/webhook/
                    ▼
              n8n (container) ──► lê/grava /home/node/.n8n-files/notas-fiscais/notas.json
                                         ▲ (montado de ./notas-fiscais no seu PC)
```

- No Docker, o nginx do painel repassa `/api/*` para `/webhook/*` do n8n pela rede interna. Por isso não há problema de CORS.
- No `npm run dev`, quem faz isso é o proxy do Vite ([painel/vite.config.js](painel/vite.config.js)), apontando para `localhost:5678`.
- [painel/src/api.js](painel/src/api.js) tem as 4 chamadas: `buscarNotas`, `marcarPagamento`, `ignorarNota`, `juntarNotas`.
- `VITE_MOCK=1` troca `/api/notas` por `/mock-notas.json`.

Código do painel:

| Arquivo | Papel |
|---|---|
| [painel/src/App.jsx](painel/src/App.jsx) | Estado, filtros (todas / a pagar / pagas), ano/mês, busca |
| [painel/src/utils.js](painel/src/utils.js) | Agrupar notas, somar totais, calcular situação (paga, a pagar, vencida) |
| [painel/src/components/Resumo.jsx](painel/src/components/Resumo.jsx) | Cards de total |
| [painel/src/components/GraficoMeses.jsx](painel/src/components/GraficoMeses.jsx) | Barras por mês do ano |
| [painel/src/components/ListaNotas.jsx](painel/src/components/ListaNotas.jsx) | Lista com botões pagar/ignorar/juntar |

## 6. Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| Painel: "Não consegui ler as notas (HTTP 404)" | Fluxo da API não está ativo | Ative o fluxo "Painel de notas – API" |
| Painel vazio, sem erro | `notas.json` ainda não existe ou vazio | Rode o gatilho manual do fluxo principal |
| n8n: erro de permissão ao gravar `notas.json` | Pasta `notas-fiscais/` criada por root, container usa usuário `node` (uid 1000) | `sudo chown -R 1000:1000 notas-fiscais` |
| Erro "access to file is not allowed" | `N8N_RESTRICT_FILE_ACCESS_TO` | Caminho do JSON precisa estar em `/home/node/.n8n-files/` (já está) |
| OAuth Google: redirect_uri_mismatch | URI errada no Google Cloud | Use `http://localhost:5678/rest/oauth2-credential/callback` |
| IA retorna 401 / 402 | Chave inválida / sem crédito no OpenRouter | Confira Header Auth e saldo |
| Porta em uso | 5678 ou 8080 ocupada | Mude `N8N_PORTA` / `PAINEL_PORTA` no `.env` |
| Gatilho Gmail não dispara | Fluxo inativo ou fuso errado | Ative o fluxo; confira `FUSO_HORARIO` no `.env` |

Obs.: `WEBHOOK_URL` e `N8N_HOST` no compose estão fixos em `localhost`. Serve para uso local; para expor na rede, mude.
