# Copa 2026 — Como subir o projeto no Linux (terminal)

Este guia mostra, passo a passo, como rodar o projeto em qualquer distribuição Linux (Ubuntu, Lubuntu, Debian, Fedora etc.) usando **Docker** e **Docker Compose**. O projeto sobe **3 containers**:

- `copa-db` → banco de dados PostgreSQL
- `copa-backend` → API em Node.js/Express
- `copa-frontend` → site estático servido pelo Nginx (faz proxy de `/api/*` para o backend)

---

## 1. Pré-requisitos

Você precisa ter instalado:

- **Docker Engine** (≥ 20.10)
- **Docker Compose v2** (já vem como plugin `docker compose`)
- `git` ou `unzip` (para baixar/extrair o projeto)

Verifique:

```bash
docker --version
docker compose version
```

### Instalando no Ubuntu/Lubuntu/Debian

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 unzip

# permite usar docker sem sudo
sudo usermod -aG docker $USER
newgrp docker        # ou: faça logout e login novamente

# inicia o serviço
sudo systemctl enable --now docker
```

### Instalando no Fedora

```bash
sudo dnf install -y docker docker-compose-plugin unzip
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
newgrp docker
```

---

## 2. Obter o projeto

Se você recebeu o `.zip`:

```bash
unzip copa-mundo-2026-docker-compose.zip
cd copa-mundo-2026-docker-compose
```

Estrutura esperada:

```
copa-mundo-2026-docker-compose/
├── backend/                  # API Node.js
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── frontend/                 # Site estático + Nginx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── public/
├── docker-compose.yml        # Orquestra os 3 containers
├── .env.example              # Modelo de variáveis de ambiente
└── README.md
```

---

## 3. Configurar variáveis de ambiente

Copie o modelo e ajuste se quiser:

```bash
cp .env.example .env
nano .env       # opcional — edite usuários, senhas, porta etc.
```

Conteúdo do `.env`:

```env
# Banco de dados
DB_USER=copa
DB_PASSWORD=copa
DB_NAME=copa

# Sessão (TROCAR em produção!)
SESSION_SECRET=troque-este-segredo-em-producao

# Frontend
FRONTEND_PORT=8080
FRONTEND_ORIGIN=http://localhost:8080
```

> **Importante**: em produção troque `SESSION_SECRET` e `DB_PASSWORD` por valores fortes.

---

## 4. Subir os containers

Na pasta do projeto:

```bash
docker compose up --build
```

O que acontece:

1. O Docker baixa as imagens base (`postgres:16-alpine`, `node:20-alpine`, `nginx:1.27-alpine`).
2. Constrói a imagem do **backend** (instala dependências do `package.json`).
3. Constrói a imagem do **frontend** (copia `public/` para o Nginx).
4. Sobe os 3 containers conectados na rede `appnet`.
5. O backend espera o Postgres ficar saudável (`healthcheck`) e cria as tabelas automaticamente.

Quando você vir algo como:

```
copa-backend  | DB pronto.
copa-backend  | Backend em http://localhost:3000
```

Abra no navegador:

```
http://localhost:8080
```

### Rodar em background (modo daemon)

```bash
docker compose up --build -d
```

Acompanhar logs:

```bash
docker compose logs -f            # todos
docker compose logs -f backend    # só backend
```

---

## 5. Comandos úteis no dia a dia

| Ação | Comando |
|---|---|
| Parar tudo (mantém dados) | `docker compose stop` |
| Subir novamente | `docker compose start` |
| Derrubar containers (mantém volume) | `docker compose down` |
| Derrubar **e apagar o banco** | `docker compose down -v` |
| Ver containers rodando | `docker compose ps` |
| Entrar no shell do backend | `docker compose exec backend sh` |
| Abrir o `psql` no banco | `docker compose exec db psql -U copa -d copa` |
| Reconstruir após mudar código | `docker compose up --build` |

### Consultar usuários cadastrados

```bash
docker compose exec db psql -U copa -d copa -c "SELECT id, username, created_at FROM users;"
```

---

## 6. Resolução de problemas

- **Porta 8080 em uso** → mude `FRONTEND_PORT=8081` no `.env` e rode novamente.
- **`permission denied` no socket do Docker** → você esqueceu de fazer `newgrp docker` ou de relogar após `usermod -aG docker`.
- **Backend não conecta no Postgres** → veja `docker compose logs db`; o backend já tem retry automático de 30 tentativas.
- **Quer começar do zero** → `docker compose down -v && docker compose up --build` (apaga o volume `db-data`).
- **Arquitetura ARM (Raspberry Pi, Mac M1 via Linux ARM)** → todas as imagens usadas (`*-alpine`) são multi-arch, funciona sem alterações.

---

## 7. Publicar em outro servidor

1. Copie a pasta inteira para o servidor (`scp -r` ou `git clone`).
2. Instale Docker + Compose (passos do item 1).
3. Crie um `.env` com senhas fortes.
4. Rode `docker compose up -d --build`.
5. (Opcional) Coloque um Nginx/Caddy/Traefik na frente para HTTPS apontando para a porta `FRONTEND_PORT`.

Pronto — o projeto está no ar.
