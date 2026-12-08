#!/bin/sh
set -e

printf 'deploy:%s\n' "$DEPLOY_PASSWORD" | chpasswd
exec /usr/sbin/sshd -D -e
