#!/usr/bin/env bash
set -euo pipefail
run="$RUNNER_TEMP/webk-run"
mkdir -p "$run"/{evidence,home,tmp}

result=0
timeout 11m docker run --rm --network none --read-only --memory 9g --memory-swap 9g \
  --cpus 3 --pids-limit 512 --ulimit fsize=536870912:536870912 --shm-size 512m \
  --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$RUNNER_TEMP/webk-source,dst=/source,readonly" \
  --mount "type=bind,src=$RUNNER_TEMP/webk-store/store,dst=/store,readonly" \
  --mount "type=bind,src=$GITHUB_WORKSPACE/sample.png,dst=/fixture/sample.png,readonly" \
  --mount "type=bind,src=$run,dst=/scratch" webk-verifier:local \
  env -i HOME=/scratch/home TMPDIR=/scratch/tmp PATH=/opt/toolchain/bin:/usr/local/bin:/usr/bin:/bin \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright TWEB_TEST_QUEUE=0 \
  bash -ec '
    cp -a /source /scratch/client
    cp -a /store /scratch/store
    cd /scratch/client
    pnpm install --frozen-lockfile --offline --ignore-scripts --store-dir /scratch/store
    node_modules/.bin/playwright test --config playwright.popups.config.ts \
      e2e/popupSandboxScreenshotRedactor.spec.ts --project chromium --workers 1 \
      --output /scratch/test-results
  ' || result=$?

mkdir -p evidence
video=$(find "$run/test-results" -type f -name video.webm -size -20M -print -quit 2>/dev/null || true)
if [ "$result" = 0 ] && [ -n "$video" ]; then
  cp "$video" evidence/webk-attachment.webm
  cp "$run/evidence/mock-send-payload.png" evidence/
elif [ "$result" != 0 ]; then
  printf 'Isolated browser check failed, exit code %s. See this run’s job log.\n' "$result" > evidence/browser-failure.txt
else
  printf 'The browser test passed but its requested recording is missing.\n' > evidence/browser-failure.txt
  result=1
fi
exit "$result"
