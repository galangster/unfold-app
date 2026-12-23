// expo-hinge 58 on SDK 57: the key window lookup it calls has another name there. Remove with SDK 58.
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../node_modules/expo-hinge/ios/HingeObserver.swift', import.meta.url);
const was = readFileSync(file, 'utf8');
const now = was.replace('Utilities.keyWindow()', 'SceneGeometry.keyWindow()');
if (!now.includes('SceneGeometry.keyWindow()')) throw new Error('expo-hinge changed: check scripts/patch-hinge.mjs');
if (now !== was) writeFileSync(file, now);
