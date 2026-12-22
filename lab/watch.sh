#!/usr/bin/env bash
# จับตอนแอปค้าง: CPU สูงติดกันหลายวินาที = เก็บ stack ของเธรดหลัก
hot=0; n=0
for i in $(seq 1 300); do
  sleep 4
  P=$(pgrep -x KinTaewNeeShop | head -1); [ -z "$P" ] && { hot=0; continue; }
  C=$(ps -o %cpu= -p "$P" | cut -d. -f1 | tr -d ' '); [ "${C:-0}" -gt 65 ] && hot=$((hot+1)) || hot=0
  [ $hot -ge 1 ] && echo "$(date +%T) pid=$P cpu=$C hot=$hot" >> watch.log
  if [ $hot -ge 4 ] && [ $n -lt 3 ]; then n=$((n+1)); hot=0; sample "$P" 3 -file "hang$n.txt" > /dev/null 2>&1; fi
done
