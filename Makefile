GO ?= $(shell command -v go 2>/dev/null || echo /home/pi/go-sdk/go/bin/go)

.PHONY: all web cli test clean

all: web cli

web:
	cd web && pnpm build

cli: web
	mkdir -p bin
	cd cli && $(GO) build -o ../bin/likeit .

test:
	cd web && pnpm lint && pnpm typecheck && pnpm test
	cd cli && $(GO) test ./...

clean:
	rm -rf bin web/dist cli/embed/viewer
