# Development workflow
# GNU Make: https://www.gnu.org/software/make/manual/
# Foundry: https://getfoundry.sh/

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

.DEFAULT_GOAL := help
.DELETE_ON_ERROR:
.NOTPARALLEL:

# Overridable development tools
FORGE ?= forge
CAST ?= cast
ANVIL ?= anvil

FOUNDRY_PROFILE ?= default
export FOUNDRY_PROFILE

# Supported test networks
QORE_RPC ?= diana
ARBITRUM_RPC ?= arbitrum_sepolia

# Local tests exclude explicitly selected network-dependent suites.
LOCAL_TEST_FLAGS := --no-match-path 'test/{fork,integration}/**'

.PHONY: help versions install update config remappings \
        build clean fmt fmt-check lint \
        test test-unit test-fuzz test-invariant test-regression \
        test-fork-diana test-fork-arbitrum test-integration \
        coverage gas-report snapshot \
        check ci deep network-check anvil

# =============================================================================
# Help and environment
# =============================================================================

help: ## Display available development commands
	@awk 'BEGIN {FS = ":.*## "; printf "\nUsage: make <target>\n\n"} /^[a-zA-Z0-9_-]+:.*## / {printf "  %-24s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

versions: ## Display installed toolchain versions
	@$(FORGE) --version
	@$(CAST) --version
	@$(ANVIL) --version
	@$(FORGE) soldeer version

config: ## Display the effective Foundry configuration
	$(FORGE) config

remappings: ## Display effective Solidity import remappings
	$(FORGE) remappings

# =============================================================================
# Dependencies
# =============================================================================

install: ## Restore dependencies through Soldeer
	$(FORGE) soldeer install

update: ## Intentionally update Solidity dependencies
	$(FORGE) soldeer update

# =============================================================================
# Build and static checks
# =============================================================================

build: ## Compile smart contracts
	$(FORGE) build

clean: ## Remove Foundry build artifacts and compiler cache
	$(FORGE) clean

fmt: ## Format Solidity source files
	$(FORGE) fmt

fmt-check: ## Check formatting without modifying files
	$(FORGE) fmt --check

lint: ## Run Foundry's Solidity linter
	$(FORGE) lint

# =============================================================================
# Local testing
# =============================================================================

test: ## Run local tests without fork or integration suites
	$(FORGE) test $(LOCAL_TEST_FLAGS) -vv

test-unit: ## Run unit tests
	$(FORGE) test --match-path 'test/unit/**' -vv

test-fuzz: ## Run fuzz tests
	$(FORGE) test --match-path 'test/fuzz/**' -vv

test-invariant: ## Run stateful invariant tests
	$(FORGE) test --match-path 'test/invariant/**' -vv

test-regression: ## Run regression tests
	$(FORGE) test --match-path 'test/regression/**' -vv

# =============================================================================
# Explicit network-dependent testing
# =============================================================================

test-fork-diana: ## Run Diana fork tests using BLOCK=<number>
	@test -n "$(BLOCK)" || { echo "Usage: make test-fork-diana BLOCK=<number>"; exit 1; }
	$(FORGE) test \
		--match-path 'test/fork/diana/**' \
		--fork-url "$(QORE_RPC)" \
		--fork-block-number "$(BLOCK)" -vvv

test-fork-arbitrum: ## Run Arbitrum fork tests using BLOCK=<number>
	@test -n "$(BLOCK)" || { echo "Usage: make test-fork-arbitrum BLOCK=<number>"; exit 1; }
	$(FORGE) test \
		--match-path 'test/fork/arbitrum/**' \
		--fork-url "$(ARBITRUM_RPC)" \
		--fork-block-number "$(BLOCK)" -vvv

test-integration: ## Run explicitly selected integration tests
	$(FORGE) test --match-path 'test/integration/**' -vvv

# =============================================================================
# Coverage and gas analysis
# =============================================================================

coverage: ## Generate coverage for local test suites
	$(FORGE) coverage $(LOCAL_TEST_FLAGS) \
		--report summary \
		--report lcov

gas-report: ## Display gas usage for local test suites
	$(FORGE) test $(LOCAL_TEST_FLAGS) --gas-report

snapshot: ## Generate a local gas snapshot
	$(FORGE) snapshot $(LOCAL_TEST_FLAGS)

# =============================================================================
# Quality gates
# =============================================================================

check: fmt-check lint build test ## Run local quality checks

ci: ## Run quality checks with the CI profile
	$(MAKE) FOUNDRY_PROFILE=ci check

deep: ## Run extended fuzz and invariant campaigns
	$(MAKE) FOUNDRY_PROFILE=deep test

# =============================================================================
# Networks
# =============================================================================

network-check: ## Verify supported testnet chain identities
	@test "$$($(CAST) chain-id --rpc-url "$(QORE_RPC)")" = "9800"
	@echo "QoreChain Diana: chain ID 9800 verified"
	@test "$$($(CAST) chain-id --rpc-url "$(ARBITRUM_RPC)")" = "421614"
	@echo "Arbitrum Sepolia: chain ID 421614 verified"

anvil: ## Start a local Prague-compatible development node
	$(ANVIL) --hardfork prague --chain-id 31337 --host 127.0.0.1

# =============================================================================
# Browser-based Diana authorization validation
# =============================================================================

.PHONY: browser-check browser-readiness browser-migration \
        browser-execute verify-diana-window

browser-check: ## Validate browser probe syntax and compilation
	bash -n script/verification/browser/run-authority-readiness.sh
	@work="$$(mktemp -d)"; \
	trap 'rm -rf -- "$$work"' EXIT; \
	bun build script/verification/browser/authority-readiness.ts \
	    --target browser --format iife \
	    --outfile "$$work/readiness.js"; \
	bun build script/verification/browser/ownership-migration.ts \
	    --target browser --format iife \
	    --outfile "$$work/workflow.js"

browser-readiness: ## Serve the read-only authority readiness probe
	bash script/verification/browser/run-authority-readiness.sh

browser-migration: ## Serve the explicit testnet ownership migration workflow
	bash script/verification/browser/run-authority-readiness.sh --migration

browser-execute: ## Serve the protected SET_PARAMETER testnet workflow
	bash script/verification/browser/run-authority-readiness.sh --execute

verify-diana-window: ## Verify native admission using TX=<EVM hash>
	@test -n "$(TX)" || { echo "Usage: make verify-diana-window TX=<hash>"; exit 1; }
	python3 script/verification/verify-diana-automatic-window.py \
	    "$(TX)" \
	    qor1p8jmh25rtcvkg62h7ngg40nnafl4hgn2wjx89k

# =============================================================================
# Historical evidence and project continuity
# =============================================================================

.PHONY: evidence-check evidence-live context context-live

evidence-check: ## Validate persisted Authorization v1 evidence
	python3 script/verification/report-authorization-v1.py

evidence-live: ## Reproduce historical Diana authorization evidence
	python3 script/verification/report-authorization-v1.py --live

context: ## Report active Foundry release, historical evidence and roadmap
	@printf '\n=== ACTIVE MVP FOUNDRY RELEASE (recorded deployment) ===\n'
	$(MAKE) foundry-release-check
	@cat deployments/diana/authorization-v1-foundry.json
	python3 script/verification/report-authorization-v1.py --context

context-live: ## Observe active Foundry state, then reproduce historical reference
	@printf '\n=== ACTIVE MVP FOUNDRY RELEASE (fresh RPC state) ===\n'
	$(MAKE) foundry-release-status
	@cat deployments/diana/authorization-v1-foundry.json
	@printf '\n=== HISTORICAL BROWSER REFERENCE (separate instance) ===\n'
	python3 script/verification/report-authorization-v1.py --context --live

# =============================================================================
# Explicit staged Diana deployment
# =============================================================================

.PHONY: deployment-test deployment-tool-test diana-deploy-dry-run diana-deploy

deployment-test: ## Test Solidity deployment stages and Diana adapter
	$(FORGE) test --match-path 'test/unit/deployment/**' -vv

deployment-tool-test: ## Test local deployment admission controls
	python3 -m unittest discover -s script/verification -p 'test_diana_deploy.py' -v

diana-deploy-dry-run: ## Prepare a new Diana creation (STAGE=target|controller)
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/deploy/diana-deploy.py dry-run "$(STAGE)"

diana-deploy: ## Submit one explicitly approved Diana creation (STAGE=target|controller)
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/deploy/diana-deploy.py broadcast "$(STAGE)"

# =============================================================================
# Recorded Foundry release and generated application ABI
# =============================================================================

.PHONY: foundry-release-test foundry-release-capture foundry-release-check         foundry-release-live foundry-release-status export-abi

foundry-release-test: ## Test recorded release evidence validation
	python3 -m unittest discover -s script/verification -p 'test_foundry_release.py' -v

foundry-release-capture: build ## Capture the recorded release once (requires original broadcast artifacts)
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/verification/verify-foundry-release.py capture

foundry-release-check: build foundry-release-test ## Check saved release against compiled artifacts
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/verification/verify-foundry-release.py check

foundry-release-live: build ## Reproduce recorded creation and admission evidence via RPC
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/verification/verify-foundry-release.py live

foundry-release-status: build ## Observe current contract state at one block
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/verification/verify-foundry-release.py status

export-abi: foundry-release-check ## Generate public ABI and deployment coordinates
	FORGE="$(FORGE)" CAST="$(CAST)" python3 script/verification/verify-foundry-release.py export
