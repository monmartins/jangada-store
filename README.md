# Jangada Store

Loja virtual fictícia, serverless, para estudar segurança de aplicações.

> Material de apoio da aula "Princípios de arquitetura e projeto seguros".

**Atenção: esta aplicação tem vulnerabilidades propositais.** Use apenas na sua
máquina, para estudo. Não publique em conta AWS, na rede da empresa ou na internet.

## Construção

- `amazon/dynamodb-local` como banco;
- `public.ecr.aws/lambda/nodejs` para as funções, uma por microsserviço;
- `gateway/server.js` no lugar do API Gateway.

| Serviço | Arquivo | O que faz |
|---|---|---|
| `auth-svc` | `src/handlers/users.js` | cadastro, login, reset de senha, perfil |
| `catalog-svc` | `src/handlers/catalog.js` | produtos, busca, avaliações, página HTML |
| `orders-svc` | `src/handlers/orders.js` | pedidos, cupons, recibos, estoque |
| `integrations-svc` | `src/handlers/integrations.js` | webhooks de parceiros, download de documentos |
| `admin-svc` | `src/handlers/admin.js` | relatórios, exportação, debug |

## Arquitetura

![Arquitetura da Jangada Store: o cliente chama o gateway, que invoca cinco funções Lambda; quatro usam o DynamoDB local e a de integrações chama destinos externos](docs/arquitetura.svg)

O gateway recebe o HTTP, monta o evento (payload v2.0) e chama a função dona da rota.
O desenho mostra o ambiente do Docker Compose, com as portas padrão.

## Execução

Precisa de Docker (com Compose), `make` e `curl`.

```bash
make up                           # build, sobe tudo e popula o banco
curl localhost:5419/health
make down                         # derruba e remove
```

Outras opções:

```bash
make up ORDERS=3                  # 3 réplicas do orders-svc
make up PORT=3333 DB_PORT=8333    # se 5419 ou 8000 estiverem ocupadas
make logs
make seed                         # volta os dados ao estado inicial
```

### Sem Docker

```bash
npm install
pip install 'moto[server]'
moto_server -p 8000 &             # faz o papel do DynamoDB
export DYNAMODB_ENDPOINT=http://127.0.0.1:8000
npm run seed
npm run start:local
```

### Com AWS SAM

```bash
sam local start-api
```

## Contas de teste

| Usuário | Senha |
|---|---|
| `ana@exemplo.com` | `ana2026` |
| `bruno@exemplo.com` | `123456` |

```bash
curl -X POST localhost:5419/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"ana@exemplo.com","password":"ana2026"}'
```

As rotas autenticadas esperam o cabeçalho `Authorization: Bearer <token>`.
A lista de rotas está no começo do `gateway/server.js`.

## Usando o Postman

O projeto não tem frontend, toda a interação é pela API. Para facilitar, há uma
coleção pronta em `postman/jangada-store.postman_collection.json`.

> Use a coleção somente contra a sua instância local. Ela traz credenciais de teste
> e altera dados (cria usuários e pedidos). Para voltar ao estado inicial: `make seed`.

1. Suba o app com `make up`.
2. No Postman, clique em **Import** e selecione o arquivo.
3. Rode **Autenticação > Login**. O token é guardado sozinho e vai nas demais requisições.
4. Rode as outras na ordem que quiser. **Criar pedido** guarda o `orderId` usado em
   **Detalhe do pedido** e **Gerar recibo**.

O endereço padrão é `http://localhost:5419`. Se você usar outra porta (ou rodar sem
Docker, que usa a 3000), mude a variável `baseUrl` na aba **Variables** da coleção.
Para entrar com outro usuário, mude `email` e `password` e rode o Login de novo.

A pasta **Administração** e a requisição **Listar usuários** são para contas de administrador.
