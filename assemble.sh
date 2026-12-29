#!/usr/bin/env bash
set -euo pipefail
run="$RUNNER_TEMP/webk-run"
mkdir -p "$run"/{home,tmp}

timeout 11m docker run --rm --network none --read-only --memory 9g --memory-swap 9g \
  --cpus 3 --pids-limit 512 --ulimit fsize=536870912:536870912 --shm-size 512m \
  --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$RUNNER_TEMP/webk-source,dst=/source,readonly" \
  --mount "type=bind,src=$RUNNER_TEMP/webk-store/store,dst=/store,readonly" \
  --mount "type=bind,src=$run,dst=/scratch" webk-verifier:local \
  env -i HOME=/scratch/home TMPDIR=/scratch/tmp PATH=/opt/toolchain/bin:/usr/local/bin:/usr/bin:/bin \
    NODE_OPTIONS=--max-old-space-size=7000 \
  bash -ec '
    cp -a /source /scratch/client
    cp -a /store /scratch/store
    cd /scratch/client
    pnpm install --frozen-lockfile --offline --ignore-scripts --store-dir /scratch/store
    node_modules/.bin/vite build --sourcemap false --outDir /scratch/live
  '
test -s "$run/live/index.html"
test -s "$run/live/screenshot-redactor/index.html"
if find "$run/live" -type l -print -quit | grep -q .; then exit 1; fi
if find "$run/live" -type f \( -name '.env*' -o -name '*.pem' -o -name '*.key' \) -print -quit | grep -q .; then exit 1; fi
mkdir -p evidence
tar -czf evidence/webk-client.tgz -C "$run/live" .
