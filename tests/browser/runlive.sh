#!/bin/bash
# runlive.sh <script> : against the live site (no test network), 3 GB cap, real model allowed (REAL=1)
timeout ${TMO:-1500} nice -n 10 docker run --rm --cpus 3 --memory ${MEM:-3g} --memory-swap ${MEM:-3g} --shm-size 1g --ipc=host \
  -e BASE=https://spy.punk.systems -e MAX_BROWSERS -e CASE -e TOKEN -e DEBUG -e MODES -e TARGET -e SHOTS -e ROUNDS -e REAL -v "${PW_MODULES:-$HOME/.npm/_npx/e41f203b7505f1fb/node_modules}":/m/node_modules:ro -v "$(dirname "$(realpath "$0")")":/w:ro -v "$PWD/${OUT:-shots-live}":/out \
  mcr.microsoft.com/playwright:v1.61.1-noble node /w/"$@"
