#!/bin/bash
# run.sh <script> : one playwright container (Chromium + WebKit), max 3 GB, 2 CPUs, low priority, on the spytest network
timeout ${TMO:-900} nice -n 15 docker run --rm --network spytest --cpus 2 --memory 3g --shm-size 512m --ipc=host \
  -e BASE -e MAX_BROWSERS -e NOFIX -e WATCH -e CASE -e PASS -e DEBUG -e TOKEN -e LIMIT -e MODES -e TARGET -e SHOTS -v "${PW_MODULES:-$HOME/.npm/_npx/e41f203b7505f1fb/node_modules}":/m/node_modules:ro -v "$(dirname "$(realpath "$0")")":/w:ro -v "$PWD/${OUT:-shots}":/out \
  mcr.microsoft.com/playwright:v1.61.1-noble node /w/"$@"
