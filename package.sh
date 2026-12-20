#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
rm -f public/project.zip public/offline.zip
npm run build
zip -q -j public/offline.zip dist/index.html راهنما.txt LICENSES.txt
zip -q -r public/project.zip src index.html tsconfig.json vite.config.ts package.json package-lock.json README.md راهنما.txt گزارش.md LICENSES.txt verify.mjs package.sh public/sw.js dist/index.html dist/sw.js
cp public/*.zip dist/
unzip -tq public/project.zip
unzip -tq public/offline.zip
