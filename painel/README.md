# Painel de Notas (React + Vite)

Mostra as notas fiscais e faturas do `notas.json` (gerado pela automação do n8n), por ano e mês,
e permite marcar faturas como pagas.

## Rodar no Docker (junto com o n8n)
Na pasta `n8n-notas` (onde está o docker-compose.yml):

    docker compose up -d --build

Painel: http://localhost:8080  ·  n8n: http://localhost:5678

## Desenvolver (com hot reload)
    npm install
    npm run dev:mock   # dados de exemplo (public/mock-notas.json), sem n8n
    npm run dev        # dados reais: o /api vai para http://localhost:5678/webhook

## Estrutura
- src/App.jsx – estado, filtros e carregamento
- src/api.js – chamadas aos webhooks (/api/notas e /api/notas/pagar)
- src/utils.js – agrupamento por nota, totais, situação (paga, a pagar, vencida)
- src/components/ – Resumo (cards), GraficoMeses (barras do ano), ListaNotas
- nginx.conf – serve o build e repassa /api para o n8n
