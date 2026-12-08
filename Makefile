COMPOSE ?= docker compose
ORDERS ?= 1
PORT ?= 3000
DB_PORT ?= 8000
export GATEWAY_PORT := $(PORT)
export DYNAMODB_PORT := $(DB_PORT)
URL = http://localhost:$(PORT)

.DEFAULT_GOAL := help
.PHONY: help up down build seed logs ps

help: ## Lista os comandos
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-8s %s\n", $$1, $$2}'

up: build ## Faz o build, sobe os serviços e popula o banco
	$(COMPOSE) up -d --remove-orphans --scale orders-svc=$(ORDERS)
	$(MAKE) --no-print-directory seed
	@echo "Aguardando o gateway..."
	@curl -fsS --retry 30 --retry-delay 1 --retry-all-errors $(URL)/health
	@printf '\nJangada Store no ar: %s\n' "$(URL)"

down: ## Para e remove containers e rede (o banco em memória é perdido)
	$(COMPOSE) --profile tools down --remove-orphans

build: ## Faz o build das imagens
	$(COMPOSE) --profile tools build

seed: ## Recria as tabelas e popula os dados de exemplo
	$(COMPOSE) run --rm seed

logs: ## Acompanha os logs
	$(COMPOSE) logs -f

ps: ## Mostra o estado dos serviços
	$(COMPOSE) ps
