#!/bin/bash
# Plays the story: play.sh duo-light, phone-light or phone-dark. Films and screenshots go to shots/.
set -u
mkdir -p shots
failed=0
# No step may hold up the rest. One that takes longer than this many seconds is stopped.
within() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
xcrun simctl list devices available | tee shots/devices.txt | grep -i duo
# The Duo has two screens, and a picture is of one of them.
shoot() { # device id, file
  within 60 xcrun simctl io "$1" screenshot "$2.png" 2>/dev/null && return
  within 60 xcrun simctl io "$1" screenshot --display=3 "$2-inside.png"
  within 60 xcrun simctl io "$1" screenshot --display=1 "$2-outside.png"
}
reports=~/Library/Logs/DiagnosticReports
# The system takes a moment to write a crash down. An app that is still open tells what it is busy with.
keep_report() { # name
  sleep 20; mkdir -p "shots/$1-crash"
  within 60 sample Daybreak 5 -file "shots/$1-crash/busy.txt" > /dev/null 2>&1
  cp "$reports"/Daybreak*.ips "shots/$1-crash/" 2>/dev/null || echo "$1: no crash report found"
}
play() { # name, device, look, flow, screen to film, seconds at most
  local id film code began look
  id=$(xcrun simctl list devices available | grep -F "    $2 (" | tail -1 | grep -oE '[0-9A-F-]{36}')
  [ -n "$id" ] || { echo "no $2"; failed=1; return; }
  within 120 xcrun simctl boot "$id" 2>/dev/null
  within 480 xcrun simctl bootstatus "$id" -b > /dev/null
  # Just after its first boot a simulator can take minutes to answer.
  for _ in 1 2 3 4; do
    within 90 xcrun simctl ui "$id" appearance "$3"
    look=$(within 60 xcrun simctl ui "$id" appearance)
    [ "$look" = "$3" ] && break
    sleep 5
  done
  [ "$look" = "$3" ] || { echo "$1: the look is '$look', not $3"; failed=1; }
  within 60 xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100 2>/dev/null
  within 180 xcrun simctl install "$id" build/Daybreak.app
  rm -f "$reports"/Daybreak*.ips
  within 120 xcrun simctl launch --stdout="$PWD/shots/$1-out.txt" --stderr="$PWD/shots/$1-err.txt" "$id" com.unfoldapp.ios.daybreak
  sleep 12
  shoot "$id" "shots/$1-0-launch"
  # When it doesn't stay open there is nothing to walk through, only a report to read.
  if ! within 60 xcrun simctl terminate "$id" com.unfoldapp.ios.daybreak 2>/dev/null; then
    echo "$1: the app closed by itself"; failed=1
    keep_report "$1"
    within 120 xcrun simctl spawn "$id" log show --last 3m --style compact --predicate 'process == "Daybreak"' 2>/dev/null | tail -400 > "shots/$1-crash/log.txt"
    within 120 xcrun simctl shutdown "$id"; return
  fi
  xcrun simctl io "$id" recordVideo ${5:+--display=$5} --codec h264 --force "shots/$1.mov" & film=$!
  # The test driver sometimes never starts, most of all on a simulator's first boot. Then nothing has been walked yet, so it goes once more.
  began=$SECONDS
  walk() { within "$2" maestro --device "$id" test --debug-output "shots/$1-log" -e NAME="$1" "simulator/$3"; }
  walk "$1" "${6:-900}" "$4"; code=$?
  if [ $code != 0 ] && [ $((SECONDS - began)) -lt 400 ] && [ -z "$(find "shots/$1-log" -type d -name "${4%.yaml}")" ]; then
    echo "$1: the driver did not start, once more"; walk "$1" "${6:-900}" "$4"; code=$?
  fi
  # At once, so a walk that runs out of time still has its pictures.
  mv ./*.png shots/ 2>/dev/null
  [ $code = 0 ] || { echo "$1: the walk ended early ($code)"; failed=1; keep_report "$1"; }
  kill -INT $film
  for _ in {1..60}; do kill -0 $film 2>/dev/null || break; sleep 1; done
  kill -9 $film 2>/dev/null; wait $film 2>/dev/null
  # A film straight from the simulator is over a gigabyte.
  within 300 avconvert --source "shots/$1.mov" --output "shots/$1.m4v" --preset PresetAppleM4V720pHD --replace > /dev/null && rm "shots/$1.mov"
  find "shots/$1-log" -name device-simulator.log -delete
  within 120 xcrun simctl spawn "$id" log show --last 6m --style compact --predicate 'process == "Daybreak" AND messageType == error' 2>/dev/null | tail -60 > "shots/$1-errors.txt"
  within 120 xcrun simctl shutdown "$id"
}
case "${1:-}" in
  # It starts closed, so the film is of the outside.
  duo-light) play "$1" 'iPhone Duo' light story.yaml 1 1200 ;;
  phone-light) play "$1" 'iPhone 18 Pro' light story.yaml ;;
  phone-dark) play "$1" 'iPhone 18 Pro' dark story.yaml ;;
  *) echo "play.sh duo-light, phone-light or phone-dark"; exit 2 ;;
esac
# What this Xcode can do to the hinge, for a walk on the open screen.
xcrun simctl help 2>&1 | grep -iE 'post|hinge|fold|display' > shots/hinge.txt; xcrun simctl help ui >> shots/hinge.txt 2>&1
ls shots
exit $failed
