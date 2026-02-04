#!/bin/bash
cd /home/runner/workspace

# Tạo symlinks từ pos/pos đến workspace root
ln -sf pos/pos/package.json .
ln -sf pos/pos/package-lock.json .
ln -sf pos/pos/vite.config.ts .
ln -sf pos/pos/tsconfig.json .
ln -sf pos/pos/esbuild.config.ts .
ln -sf pos/pos/tailwind.config.ts .
ln -sf pos/pos/postcss.config.js .
ln -sf pos/pos/drizzle.config.ts .
ln -sf pos/pos/.env .

# Symlinks cho directories
ln -sf pos/pos/server .
ln -sf pos/pos/client .
ln -sf pos/pos/shared .
ln -sf pos/pos/dist .
ln -sf pos/pos/node_modules .

echo "✅ Symlinks created successfully!"
