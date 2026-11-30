#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
if (( $# != 1 )); then echo 'Usage: bash apps/web/build.sh NEW_DIRECTORY' >&2; exit 1; fi
out="$(realpath -m -- "$1")"
case "$out/" in "$root/"*) echo '[STOP] Build outside repository' >&2; exit 1;; esac
if [[ -e "$out" || -L "$out" ]]; then echo '[STOP] Output already exists; choose another directory' >&2; exit 1; fi
# Validate all four saved inputs through the same application port before copying.
for id in usdc weth uniswap-v3-factory diana-reference; do
    bun core/agent/review-session.cli.ts --saved "$id" >/dev/null
done
mkdir -p -- "$(dirname -- "$out")"
mkdir -- "$out"
mkdir -- "$out/evidence"
bun build apps/web/app.ts --target=browser --outfile "$out/app.js"
cp -- apps/web/index.html apps/web/style.css "$out/"
for id in usdc weth uniswap-v3-factory; do
    cp -- "core/investigation/evidence/arbitrum-sepolia/authority-$id-v1.json" "$out/evidence/"
done
cp -- core/investigation/evidence/diana/authorization-v1-observations.json "$out/evidence/diana-reference.json"
printf '[PASS] Static preview built at %s (browser smoke test still required)\n' "$out"
