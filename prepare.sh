#!/usr/bin/env bash
set -euo pipefail

base=1ae8c3d000d58329e23e92a64edfe5a7ca48c83e
source_dir="$RUNNER_TEMP/webk-source"
mkdir -p "$source_dir" "$RUNNER_TEMP/webk-run" "$RUNNER_TEMP/webk-store"
git -C "$source_dir" init --quiet
git -C "$source_dir" -c core.hooksPath=/dev/null fetch --no-tags --depth=1 https://github.com/morethanwords/tweb.git "$base"
git -C "$source_dir" -c core.hooksPath=/dev/null checkout --detach FETCH_HEAD
test "$(git -C "$source_dir" rev-parse HEAD)" = "$base"
git -C "$source_dir" -c core.hooksPath=/dev/null submodule update --init --depth 1
git -C "$source_dir" apply --check "$GITHUB_WORKSPACE/webk-redactor.patch"
git -C "$source_dir" apply "$GITHUB_WORKSPACE/webk-redactor.patch"
mkdir -p "$source_dir/public/screenshot-redactor"
tar -xzf "$GITHUB_WORKSPACE/redactor-runtime.tgz" -C "$source_dir/public/screenshot-redactor"
cp "$GITHUB_WORKSPACE/popupSandboxScreenshotRedactor.spec.ts" "$source_dir/e2e/"

docker build --tag webk-verifier:local - <<'DOCKER'
FROM mcr.microsoft.com/playwright:v1.61.1-noble@sha256:b5812704e1824d08f16c4abef84dc9b8ad43a28777221e1b1a9679d0f763149f
RUN curl --fail --silent --show-error https://nodejs.org/dist/v24.19.0/node-v24.19.0-linux-x64.tar.xz -o /tmp/node.tar.xz && \
    echo '14b342e71204f811bde6153be8e04b62aef63c236fef92b55f9c83154b409647  /tmp/node.tar.xz' | sha256sum -c && \
    mkdir -p /opt/toolchain && tar -xJf /tmp/node.tar.xz --strip-components=1 -C /opt/toolchain && \
    PATH=/opt/toolchain/bin:$PATH npm install --global --prefix /opt/toolchain --ignore-scripts pnpm@11.16.0 && \
    rm /tmp/node.tar.xz
ENV PATH="/opt/toolchain/bin:/usr/local/bin:/usr/bin:/bin"
DOCKER

# Fetch packages without executing the project or package lifecycle hooks.
docker run --rm --user "$(id -u):$(id -g)" -v "$source_dir:/source:ro" \
  -v "$RUNNER_TEMP/webk-store:/pkg" -w /pkg webk-verifier:local \
  env -i HOME=/pkg PATH=/opt/toolchain/bin:/usr/local/bin:/usr/bin:/bin \
  bash -c 'cp /source/{package.json,pnpm-lock.yaml,pnpm-workspace.yaml} .; cp -r /source/patches .; pnpm fetch --ignore-scripts --store-dir /pkg/store'
