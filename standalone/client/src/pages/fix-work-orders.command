#!/bin/bash
set -euo pipefail
cd "$HOME/Desktop"
OUT="$HOME/Desktop/work-orders.tsx"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
printf '晟風 ERP 派工單時間修復\n'
printf '請選擇你目前專案內的 work-orders.tsx（standalone/client/src/pages/）。\n'
SRC=$(osascript -e 'POSIX path of (choose file with prompt "選擇 standalone/client/src/pages/work-orders.tsx 原始檔案")') || exit 1
if [[ "$(basename "$SRC")" != "work-orders.tsx" ]]; then echo '檔名不正確，未修改任何檔案。'; exit 1; fi
if [[ -e "$OUT" ]]; then OUT="$HOME/Desktop/派工單修正版/work-orders.tsx"; mkdir -p "$(dirname "$OUT")"; fi
if [[ -e "$OUT" ]]; then echo '桌面已有修正版，請先移走，避免覆蓋。'; exit 1; fi
/usr/bin/perl -0777 -e 'use strict; use warnings; my $s=<>; my $n=($s =~ s/scheduledTime: o\.scheduledTime \?\? "",/scheduledTime: (o.scheduledTime ?? "").slice(0, 5),/g); die "Source version mismatch; no file generated.\n" unless $n == 1; print $s;' "$SRC" > "$TMP/work-orders.tsx"
cp "$TMP/work-orders.tsx" "$OUT"
printf '修正版已產生：%s\n原始檔未修改。請將修正版覆蓋到原專案相同位置。\n' "$OUT"
open -R "$OUT"
