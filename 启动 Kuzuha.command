#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export PATH="$HOME/.nvm/versions/node/v24.14.0/bin:/opt/homebrew/bin:$PATH"
if [[ ! -d node_modules/electron ]]; then
  npm ci || exit 1
fi
npm start
