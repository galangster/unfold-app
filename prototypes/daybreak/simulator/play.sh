#!/bin/bash
# Plays the story on an iPhone and on the iPhone Duo, in light and dark. Films and screenshots go to shots/.
set -u
mkdir -p shots
failed=0
xcrun simctl list devices available | tee shots/devices.txt | grep -i duo
play() { # name, device, look, flow
  local id film
  id=$(xcrun simctl list devices available | grep -F "    $2 (" | tail -1 | grep -oE '[0-9A-F-]{36}')
  [ -n "$id" ] || { echo "no $2"; failed=1; return; }
  xcrun simctl boot "$id" 2>/dev/null
  xcrun simctl bootstatus "$id" -b > /dev/null
  xcrun simctl ui "$id" appearance "$3"
  xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100 2>/dev/null
  xcrun simctl install "$id" build/Daybreak.app
  xcrun simctl launch "$id" com.unfoldapp.ios.daybreak
  sleep 9
  xcrun simctl io "$id" screenshot "shots/$1-0-launch.png"
  xcrun simctl terminate "$id" com.unfoldapp.ios.daybreak
  xcrun simctl io "$id" recordVideo --codec h264 --force "shots/$1.mov" & film=$!
  maestro --device "$id" test --debug-output "shots/$1-log" -e NAME="$1" "simulator/$4" || failed=1
  kill -INT $film; wait $film
  xcrun simctl spawn "$id" log show --last 6m --style compact --predicate 'process == "Daybreak" AND messageType == error' 2>/dev/null | tail -60 > "shots/$1-errors.txt"
  xcrun simctl shutdown "$id"
}
play phone-light 'iPhone 18 Pro' light story.yaml
play phone-dark 'iPhone 18 Pro' dark story.yaml
play duo-light 'iPhone Duo' light story.yaml
mv ./*.png shots/ 2>/dev/null
ls shots
exit $failed
