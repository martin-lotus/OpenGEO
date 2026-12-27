#!/bin/zsh
# user-operated local launcher: no terminal password, model requests only after confirmation in the UI.
set -u
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'require("node:sqlite")' >/dev/null 2>&1; then
  echo "请先安装支持 node:sqlite 的 Node 22.13+（推荐 25）。"
  read "reply?按回车退出..."
  exit 1
fi
export GEO_DB_PATH="${GEO_DB_PATH:-.local/v3.sqlite}"
export GEO_PORT="${GEO_PORT:-8787}"
echo "启动 GEO V3：首次在网页设置管理员密码，无需在终端输入。"
node src/local-start/launch.mjs
rc=$?
if [[ "$rc" != 0 ]]; then echo "启动未成功，未绕过权限。"; read "reply?按回车退出..."; fi
exit "$rc"
