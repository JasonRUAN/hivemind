#!/usr/bin/env bash
#
# One-time setup: register the five Hivemind agents as on-chain ERC-8004
# identities on Injective using the official @injective/agent-sdk.
#
# The official SDK/CLI is not published to npm yet, so this script clones and
# builds it into .tooling/ (git-ignored), then runs scripts/register-agents.mjs.
#
# Prereqs (in .env.local): INJECTIVE_PRIVATE_KEY (+ a little testnet INJ for gas)
# and PINATA_JWT (IPFS upload). See .env.example.
#
#   pnpm gen:agents
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TOOLING_DIR="$ROOT/.tooling"
SDK_DIR="$TOOLING_DIR/injective-agent-sdk"
REPO="https://github.com/InjectiveLabs/injective-agent-sdk.git"

echo "==> 准备官方 Injective Agent SDK（ERC-8004）..."
mkdir -p "$TOOLING_DIR"
if [ -d "$SDK_DIR/.git" ]; then
  git -C "$SDK_DIR" pull --ff-only || true
else
  git clone --depth 1 "$REPO" "$SDK_DIR"
fi

echo "==> 安装依赖并构建 ..."
cd "$SDK_DIR"
if command -v pnpm >/dev/null 2>&1; then
  pnpm install
  pnpm -r build
else
  npm install
  npm run build --workspaces --if-present
fi
cd "$ROOT"

if [ ! -f "$SDK_DIR/packages/sdk/dist/index.js" ]; then
  echo "✗ 官方 SDK 构建产物缺失，请检查上面的构建日志。" >&2
  exit 1
fi

echo "==> 执行链上身份注册 ..."
node "$ROOT/scripts/register-agents.mjs"
