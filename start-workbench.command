#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
exec ./apps/workbench/start-workbench.command
