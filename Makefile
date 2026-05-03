SHELL := /bin/bash
.DEFAULT_GOAL := dev

.PHONY: dev dev-frontend dev-backend build test lint db-generate db-migrate install

install:
	npm install

dev:
	npx concurrently -k -n frontend,backend -c yellow,cyan \
		"make dev-frontend" \
		"make dev-backend"

dev-frontend:
	npx nodemon --watch app --watch src --ext ts,tsx,css --exec "npx next dev --hostname 0.0.0.0 --port 3000"

dev-backend:
	npx nodemon --watch src/server --watch src/db --watch src/lib --watch tests --ext ts --exec "npx tsx src/server/index.ts"

build:
	npm run build

test:
	npm run test

lint:
	npm run lint

db-generate:
	npm run db:generate

db-migrate:
	npm run db:migrate
