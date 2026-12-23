import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import * as ts from 'typescript';

import { FontSize, Leading } from '@/constants/fonts';
import { LINE_HEIGHTS, Typography } from '@/constants/typography';

const root = join(__dirname, '../..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return /^(__tests__|qa|dev|widgets|constants)$/.test(entry.name) ? [] : files(full);
    return /\.tsx?$/.test(entry.name) && !/^qa-/.test(entry.name) ? [full] : [];
  });

/** `FontSize.sm`, `FontSize['2xl']` and `Leading[20]` as the step's name. */
const step = (value: string | undefined, scale: string) =>
  value?.match(new RegExp(`^${scale}(?:Tokens)?(?:\\.(\\w+)|\\['?([\\w.]+)'?\\])$`))?.slice(1).find(Boolean);

const allowed = (family: 'inter' | 'display', size: string): readonly number[] =>
  (LINE_HEIGHTS[family] as Record<string, readonly number[]>)[size] ?? [];

describe('line heights', () => {
  it('pair every size with one of the heights in the table', () => {
    const offenders: string[] = [];
    let checked = 0;
    for (const file of files(root)) {
      const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isObjectLiteralExpression(node)) {
          const value = (name: string) =>
            node.properties.filter(ts.isPropertyAssignment).find((p) => p.name.getText() === name)?.initializer.getText();
          const size = step(value('fontSize'), 'FontSize');
          const leading = step(value('lineHeight'), 'Leading');
          if (size && leading) {
            checked += 1;
            const family = value('fontFamily');
            const heights = family === undefined
              ? [...allowed('inter', size), ...allowed('display', size)]
              : allowed(/\.display/.test(family) ? 'display' : 'inter', size);
            if (!heights.includes(Leading[leading as unknown as keyof typeof Leading])) {
              const { line } = source.getLineAndCharacterOfPosition(node.getStart());
              offenders.push(`${relative(root, file)}:${line + 1} ${family ?? '?'} ${size}/${leading}`);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(checked).toBeGreaterThan(200);
    expect(offenders).toEqual([]);
  });

  it('are the ones the presets use', () => {
    const offenders = Object.entries(Typography).filter(([, preset]) => {
      if (!('lineHeight' in preset)) return false;
      const size = Object.entries(FontSize).find(([, value]) => value === preset.fontSize)![0];
      return !allowed(/Editorial/.test(preset.fontFamily) ? 'display' : 'inter', size).includes(preset.lineHeight);
    });
    expect(offenders).toEqual([]);
  });
});
