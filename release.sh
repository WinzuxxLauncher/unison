#!/data/data/com.termux/files/usr/bin/bash
# Использование: bash release.sh 1.0.0
set -e
VER="$1"
[ -z "$VER" ] && { echo "Укажите версию: bash release.sh 1.0.0"; exit 1; }
command -v git >/dev/null || pkg install -y git
[ -d .git ] || { git init -b main; git remote add origin https://github.com/WinzuxxLauncher/unison.git; }
git config user.name >/dev/null || git config user.name "WinzuxxLauncher"
git config user.email >/dev/null || git config user.email "unison-builder@localhost"
sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"$VER\"/" package.json
git add -A
git commit -m "Версия $VER" || true
git tag "v$VER"
git push -u origin main
git push origin "v$VER"
echo "Готово. Сборка идёт на GitHub: https://github.com/WinzuxxLauncher/unison/actions"
