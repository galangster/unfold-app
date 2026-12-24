/**
 * unfold/type-presets — a face, a size and a line height are chosen together, as
 * one preset from constants/typography, not put side by side in a screen.
 *
 * `eslint --fix` rewrites a style that names its face, size and height with
 * tokens. The preset holds the same three values, so nothing moves.
 * It cannot guess a face that is not written down or choose for a style that
 * picks its size as it runs, so those are left to a person.
 *
 * Sizes that follow the reader's own text setting are computed, not picked from
 * the scale, and are left alone. So is a face on its own: a bold word inside a
 * paragraph keeps the size around it.
 */

const FACE = { body: "text", ui: "text", bodyMedium: "medium", uiMedium: "medium", uiSemiBold: "strong", display: "title" };
const PRESETS = "@/constants/typography";
const FONTS = "@/constants/fonts";

/** Line heights by size, read from LINE_HEIGHTS so there is one table. */
/* global __dirname */
function readTable() {
  const { readFileSync } = require("fs");
  const { join } = require("path");
  const source = readFileSync(join(__dirname, "../src/constants/typography.ts"), "utf8");
  const [, table] = source.match(/export const LINE_HEIGHTS = (\{[\s\S]*?\n\}) as const;/);
  return Function(`"use strict"; return (${table});`)();
}
let heights;
const heightsOf = (face, size) => {
  heights ??= readTable();
  return heights[face === "title" ? "display" : "inter"][size];
};

const member = (object, key) => `${object}${/^[a-z]\w*$/i.test(key) ? `.${key}` : `['${key}']`}`;

module.exports = {
  meta: {
    type: "problem",
    fixable: "code",
    docs: { description: "Require a type preset where a face, size or line height is set" },
    schema: [],
    messages: {
      preset: "This text style is put together by hand. Use {{preset}} from constants/typography.",
      face: "This sets a type size without saying the face. Use a preset such as ...Type.line.text.{{size}} from constants/typography.",
      choice: "This picks between two sizes. Pick between two presets: ...(large ? Type.line.title.xl : Type.line.title.md).",
      height: "This line height is on its own. It comes with the size, in a Type or Typography preset.",
      pair: "No preset has this size with this line height. Pick one from LINE_HEIGHTS in constants/typography.",
      missing: "Type is not imported from constants/typography.",
      unused: "{{name}} is no longer used here.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    /** Local name of a token table to the name it was exported under. */
    const tables = new Map();
    let fontsImport = null;
    let presetsImport = null;

    /** `FontSize['2xl']` as { table: 'FontSize', key: '2xl' }. */
    const token = (node) => {
      if (node?.type !== "MemberExpression" || node.object.type !== "Identifier") return null;
      const table = tables.get(node.object.name);
      const key = node.computed ? node.property.value : node.property.name;
      return table && key !== undefined ? { table, key: String(key) } : null;
    };

    const bare = (node) => (/^TS(As|Satisfies|NonNull)Expression$/.test(node?.type) ? bare(node.expression) : node);
    /** Every value a `? :` can give. */
    const branches = (node) => {
      const value = bare(node);
      return value?.type === "ConditionalExpression" ? [...branches(value.consequent), ...branches(value.alternate)] : [value];
    };

    /** The style with `typed` cut out of it and `preset` in place of the first. */
    const rewrite = (typed, preset) => {
      const start = typed[0].range[0];
      const ends = typed.map((property) => {
        const after = sourceCode.getTokenAfter(property);
        return after.value === "," ? after.range[1] : property.range[1];
      });
      const end = ends.at(-1);
      let text = "";
      let from = typed[0].range[1];
      typed.slice(1).forEach((property, i) => {
        text += sourceCode.text.slice(from, property.range[0]).trimEnd();
        from = ends[i + 1];
      });
      // `{ ...Type.line.text.sm, }` on one line reads as a slip.
      const next = sourceCode.getTokenAfter(typed.at(-1));
      const closing = next.value === "," ? sourceCode.getTokenAfter(next) : next;
      if (closing.value === "}" && closing.loc.start.line === typed.at(-1).loc.end.line) text = text.replace(/,\s*$/, "");
      return { range: [start, end], text: preset + text };
    };

    return {
      ImportDeclaration(node) {
        if (node.source.value === FONTS && node.importKind !== "type") fontsImport = node;
        if (node.source.value === PRESETS && node.importKind !== "type") presetsImport = node;
        if (node.source.value !== FONTS) return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier") tables.set(specifier.local.name, specifier.imported.name);
        }
      },
      ObjectExpression(node) {
        const find = (name) => node.properties.find((p) => p.type === "Property" && !p.computed && (p.key.name ?? p.key.value) === name);
        const [family, size, leading] = ["fontFamily", "fontSize", "lineHeight"].map(find);
        // `large ? FontSize.xl : FontSize.md`: a choice between two presets.
        if (branches(size?.value).length > 1 && branches(size.value).some((node) => token(node)?.table === "FontSize")) {
          return context.report({ node: size, messageId: "choice" });
        }
        const sizeToken = token(bare(size?.value));
        const leadingToken = token(leading?.value);
        const onScale = sizeToken?.table === "FontSize";
        const onLeading = leadingToken?.table === "Leading";
        if (!onScale && !onLeading) return;
        if (!onScale) {
          // A size worked out from the reader's setting may still have a fixed height.
          if (!size) context.report({ node: leading, messageId: "height" });
          return;
        }
        if (!family) {
          context.report({ node: size, messageId: "face", data: { size: sizeToken.key } });
          return;
        }
        const familyToken = token(family.value);
        // A face chosen at run time goes beside the preset: `...Type.line.text.sm, fontFamily: chosen`.
        const face = familyToken?.table === "FontFamily" ? FACE[familyToken.key] : undefined;
        const base = face ?? "text";
        let preset;
        if (!leading) preset = `Type.line.${member(base, sizeToken.key)}`;
        else {
          const options = heightsOf(base, sizeToken.key) ?? [];
          const height = Number(leadingToken?.key);
          if (height === options[0]) preset = `Type.block.${member(base, sizeToken.key)}`;
          else if (height === options.at(-1)) preset = `Type.read.${member(base, sizeToken.key)}`;
          else if (base === "text" && sizeToken.key === "base" && height === 24) preset = "Typography.bodyMd";
        }
        if (!preset) {
          if (leading && !onLeading) preset = `Type.line.${member(base, sizeToken.key)}`;
          else return context.report({ node: size, messageId: "pair" });
        }
        const typed = [family, size, onLeading ? leading : null].filter(Boolean).sort((a, b) => a.range[0] - b.range[0]);
        // A spread after the first of them could change what wins. A `//` right before one that is cut out would swallow the line after it.
        const spreadAfter = node.properties.some((p) => p.type === "SpreadElement" && p.range[0] > typed[0].range[0]);
        const commented = typed.some((p, i) => sourceCode.getCommentsInside(p).length > 0 || sourceCode.getCommentsAfter(p).length > 0 || (i > 0 && sourceCode.getCommentsBefore(p).length > 0));
        context.report({
          node: typed[0],
          messageId: "preset",
          data: { preset: `...${preset}` },
          fix: spreadAfter || commented ? null : (fixer) => {
            const { range, text } = rewrite(typed, face ? `...${preset}` : `...${preset}, ${sourceCode.getText(family)}`);
            return fixer.replaceTextRange(range, text);
          },
        });
      },
      "Program:exit"(program) {
        const missing = new Set(sourceCode.scopeManager.globalScope.through.map((r) => r.identifier.name).filter((name) => name === "Type" || name === "Typography"));
        if (missing.size) {
          const names = [...missing].sort();
          context.report({
            node: program.body[0],
            messageId: "missing",
            fix(fixer) {
              if (presetsImport) return presetsImport.specifiers[0]?.type !== "ImportSpecifier" ? null : fixer.insertTextBefore(presetsImport.specifiers[0], `${names.join(", ")}, `);
              const line = `import { ${names.join(", ")} } from '${PRESETS}';`;
              const above = fontsImport ?? program.body.filter((n) => n.type === "ImportDeclaration").at(-1);
              return above ? fixer.insertTextAfter(above, `\n${line}`) : fixer.insertTextBefore(program.body[0], `${line}\n`);
            },
          });
        }
        if (!fontsImport) return;
        const unused = fontsImport.specifiers.filter((s) => s.type === "ImportSpecifier" && sourceCode.getDeclaredVariables(s).every((v) => v.references.length === 0));
        if (!unused.length) return;
        context.report({
          node: unused[0],
          messageId: "unused",
          data: { name: unused.map((s) => s.local.name).join(", ") },
          fix(fixer) {
            const kept = fontsImport.specifiers.filter((s) => !unused.includes(s));
            if (kept.length) return fixer.replaceTextRange([fontsImport.specifiers[0].range[0], fontsImport.specifiers.at(-1).range[1]], kept.map((s) => sourceCode.getText(s)).join(", "));
            const next = sourceCode.text[fontsImport.range[1]] === "\n" ? 1 : 0;
            return fixer.removeRange([fontsImport.range[0], fontsImport.range[1] + next]);
          },
        });
      },
    };
  },
};
