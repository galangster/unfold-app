/**
 * unfold/design-tokens — style values come from src/constants, not from the
 * keyboard. Reports a literal color, size, font or duration where a token
 * belongs, and any className (the app has no Tailwind theme). A color counts
 * wherever it is typed: under any key, in a gradient array, or inside CSS text.
 *
 * Zero and `transparent` are always fine. `width` and `height` are layout facts
 * rather than scale steps, so they are not checked, except the 44 point touch
 * area, the least height of a row and a line drawn as a thin box. `maxWidth` is a step of `Measure`. Vibration goes through lib/haptics.
 */

const SPACE = /^(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?$|^(gap|rowGap|columnGap)$/;
const RADIUS = /^border([A-Z][a-z]+)*Radius$/;
const STROKE = /^border([A-Z][a-z]+)?Width$/;
const TOUCH = /^(min)?(width|height)$/i;
const TOUCH_AREA = 44;
/** The least height of a row, in the steps of `Size`. */
const ROWS = new Set([TOUCH_AREA, 60, 64, 68]);
/** `height: 1` is a divider, and `Stroke` says how thick. */
const HAIR = /^(width|height)$/;
const HAIRS = new Set([0.5, 1, 1.5]);
const COLOR = /(^|[a-z])color$|^background$/i;
const COLOR_ATTRIBUTES = /^(color|fill|stroke|stopColor|tintColor|placeholderTextColor|selectionColor|cursorColor)$/;
/** `size` is a type of scale step only on an icon or a spinner. */
const ICON = /icon$|^(IconComponent|ActivityIndicator)$/i;
const COLOR_VALUE = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\(.*|[a-z]+)$/i;
/** Not a color of their own. `yellow` is the name of a highlighter, saved with a reader's words. */
const NO_COLOR = /^(transparent|inherit|none|auto|currentcolor|yellow)$/i;

const CSS_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6})\b|\brgba?\(\s*\d/i;
/** Inside CSS text: a color by name or in short form, a typed space or corner, a typed time. */
const CSS_VALUES = [
  /\b(?:color|background|border(?:-[a-z]+)*|fill|stroke):[^;$]*(?:#[0-9a-f]{3}\b|(?<![-\w])(?:white|black|gr[ae]y|red)\b)/i,
  /\b(?:padding|margin|gap|border-radius)(?:-[a-z]+)*:[^;$]*\b[1-9]\d*(?:\.\d+)?px/i,
  /\b(?:line-height|letter-spacing):\s*-?[\d.]*[1-9][\d.]*px/i,
  /\b(?:transition|animation)(?:-[a-z]+)*:[^;$]*\b\d*\.?[1-9]\d*m?s\b/i,
];
/** Points are print sizes, so only px counts. */
const CSS_TYPE = /\bfont-size:\s*[\d.]+px/i;
/** withDelay(200, ...) and entering.delay(200). Zero and one frame are fine. */
const FRAME_MS = 16;
/** `Spacing['2'] * 1.3` is a step the scale doesn't have. */
const SCALE = /^(Spacing|FontSize|Radius|IconSize|Leading)$/;
const onScale = (node) => node.type === "MemberExpression" && SCALE.test(node.object.name);

const TOKENS = {
  color: "useTheme().colors, or Fixed in constants/colors",
  fontFamily: "FontFamily in constants/fonts",
  fontSize: "FontSize or Typography",
  lineHeight: "Leading or Typography",
  letterSpacing: "Tracking",
  space: "Spacing in constants/spacing",
  radius: "Radius in constants/radius",
  shadow: "Shadow, Glow or elevated() in constants/shadows",
  easing: "Ease in constants/animations",
  motion: "Duration, Narrative or Loop in constants/animations",
  delay: "Delay or beat() in constants/animations",
  spring: "Spring or SpringConfig in constants/animations",
  untimed: "a duration from constants/animations: the library's own is not ours",
  curve: "a curve from Ease in constants/animations: the library's own is not ours",
  layout: "easeLayout() in lib/ease-layout: it keeps to our timing and to reduced motion",
  weight: "a FontFamily: each weight is its own font",
  disabled: "DISABLED_OPACITY in components/ui/utils",
  tier: "elevated(tier, isDark): a shadow alone cannot be seen on dark",
  press: "PressOpacity in constants/spacing",
  unpressed: "activeOpacity={PressOpacity.default}: the library's own press fades to 0.2",
  tint: "Tint or Veil in constants/tint",
  stroke: "Stroke in constants/spacing",
  touch: "Size.touch in constants/spacing",
  row: "Size.touch, row, rowLarge or rowTall in constants/spacing",
  hair: "Stroke in constants/spacing",
  layer: "Layer in constants/spacing",
  measure: "Measure in constants/spacing",
  reach: "Reach or Spacing in constants/spacing",
  cap: "TextCap in constants/typography",
  strength: "Tint or Veil in constants/tint",
  iconWeight: "IconWeight in constants/spacing",
  haptic: "Touch in lib/haptics",
  icon: "IconSize in constants/spacing",
  css: "the theme, WebFontStack and FontSize, through ${}",
};

const DISABLED = /disabled|isSending|isSaving|isPurchasing|isLoading|canSend|canSave|locked/i;
/** `opacity: ready ? 1 : 0.45` fades the words inside, whatever the condition is called. */
const fades = (node) => node.type === "Literal" && node.value > 0 && node.value < 1;
const isOne = (node) => node.type === "Literal" && node.value === 1;

function kindOf(name) {
  if (SPACE.test(name)) return "space";
  if (RADIUS.test(name)) return "radius";
  if (STROKE.test(name)) return "stroke";
  if (name === "minHeight") return "row";
  if (TOUCH.test(name)) return "touch";
  if (name === "zIndex") return "layer";
  if (name === "maxWidth") return "measure";
  if (name === "maxFontSizeMultiplier") return "cap";
  if (name === "fontSize" || name === "lineHeight" || name === "letterSpacing" || name === "fontFamily") return name;
  if (name === "fontWeight") return "weight";
  if (name === "damping" || name === "stiffness" || name === "dampingRatio") return "spring";
  if (name === "shadowOpacity" || name === "shadowRadius" || name === "elevation") return "shadow";
  if (name === "duration") return "motion";
  if (name === "delay") return "delay";
  if (COLOR.test(name)) return "color";
  return null;
}

/** Literal nodes a value can resolve to, looking through ternaries, ?? and casts. */
function literals(node) {
  if (!node) return [];
  switch (node.type) {
    case "Literal":
    case "TemplateLiteral":
      return [node];
    case "UnaryExpression":
      return node.operator === "-" ? literals(node.argument) : [];
    case "ConditionalExpression":
      return [...literals(node.consequent), ...literals(node.alternate)];
    case "LogicalExpression":
      return [...literals(node.left), ...literals(node.right)];
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
      return literals(node.expression);
    case "BinaryExpression":
      // Spacing.md + 2 is a new step, typed in by hand. Ratios (size * 0.5) are not.
      if (node.operator === "+" || node.operator === "-") return [...literals(node.left), ...literals(node.right)];
      if (node.operator !== "*" && node.operator !== "/") return [];
      if (node.left.type === "Literal" && node.right.type === "Literal") return [node.left];
      return onScale(node.left) || onScale(node.right) ? [...literals(node.left), ...literals(node.right)] : [];
    case "JSXExpressionContainer":
      return literals(node.expression);
    case "CallExpression":
      // alpha('#fff', 0.1) is still a typed-in color.
      if (node.callee.type === "MemberExpression" && node.callee.object.name === "Math" && /^(max|min)$/.test(node.callee.property.name)) return node.arguments.flatMap(literals);
      return node.callee.type === "Identifier" && node.callee.name === "alpha" ? literals(node.arguments[0]) : [];
    default:
      return [];
  }
}

function isHandTyped(kind, node) {
  if (node.type === "TemplateLiteral") {
    return kind === "color" && (/^(#|(rgb|hsl)a?\(\s*\d)/i.test(node.quasis[0].value.raw) || (node.expressions.length === 0 && COLOR_VALUE.test(node.quasis[0].value.raw) && !NO_COLOR.test(node.quasis[0].value.raw)));
  }
  if (kind === "color") return typeof node.value === "string" && COLOR_VALUE.test(node.value) && !NO_COLOR.test(node.value);
  if (kind === "fontFamily") return typeof node.value === "string";
  if (kind === "weight") return true;
  if (kind === "touch") return node.value === TOUCH_AREA;
  if (kind === "row") return ROWS.has(node.value);
  if (kind === "hair") return HAIRS.has(node.value);
  if (kind === "strength") return typeof node.value === "number" && fades(node);
  if (kind === "layer") return typeof node.value === "number" && node.value !== 0;
  if (kind === "iconWeight") return typeof node.value === "string";
  if (kind === "delay") return typeof node.value === "number" && node.value > FRAME_MS;
  if (typeof node.value === "string") return /^-?[\d.]*[1-9][\d.]*px$/.test(node.value);
  return typeof node.value === "number" && node.value !== 0;
}

module.exports = {
  meta: {
    type: "problem",
    docs: { description: "Require design tokens for style values" },
    schema: [],
    messages: {
      token: "{{value}} is typed in by hand. Use {{token}}.",
      className: "className has no effect here: the app has no Tailwind theme. Use style with the design tokens.",
    },
  },
  create(context) {
    const icons = new Set();
    const reported = new Set();
    const report = (kind, label, node) => {
      if (reported.has(node)) return;
      reported.add(node);
      context.report({ node, messageId: "token", data: { value: label, token: TOKENS[kind] } });
    };
    /** `const PAD = 13` is the same number with a name on it. */
    const named = (node) => {
      if (node?.type === "JSXExpressionContainer") return named(node.expression);
      // `SIZES.pad`, from `const SIZES = { pad: 13 }` in the same file.
      if (node?.type === "MemberExpression" && node.object.type === "Identifier") {
        const table = initOf(node.object);
        const key = node.computed ? node.property.value : node.property.name;
        if (table?.type !== "ObjectExpression" || key === undefined) return [];
        return table.properties.filter((p) => p.type === "Property" && String(p.key.name ?? p.key.value) === String(key)).flatMap((p) => literals(p.value));
      }
      return node?.type === "Identifier" ? literals(initOf(node)) : [];
    };
    /** What a name was given when it was declared. */
    const initOf = (node) => {
      for (let scope = context.sourceCode.getScope(node); scope; scope = scope.upper) {
        const found = scope.set.get(node.name);
        if (!found) continue;
        const definition = found.defs[0];
        const init = definition?.type === "Variable" && definition.node.id.type === "Identifier" ? definition.node.init : null;
        return init?.type === "TSAsExpression" || init?.type === "TSSatisfiesExpression" ? init.expression : init;
      }
      return null;
    };
    const checkKind = (kind, name, value) => {
      for (const node of [...literals(value), ...named(value)]) {
        if (isHandTyped(kind, node)) report(kind, `${name}: ${context.sourceCode.getText(node)}`, node);
      }
    };
    /** `i * 40`: the step between list items is a token too. */
    const checkDelay = (name, value) => {
      if (value?.type === "JSXExpressionContainer") return checkDelay(name, value.expression);
      if (value?.type === "BinaryExpression" && value.operator === "*") {
        checkDelay(name, value.left);
        checkDelay(name, value.right);
      } else checkKind("delay", name, value);
    };
    const check = (name, value) => {
      if (kindOf(name) === "delay") return checkDelay(name, value);
      if (name === "hitSlop") {
        const sides = value?.type === "JSXExpressionContainer" ? value.expression : value;
        const table = sides?.type === "Identifier" ? initOf(sides) : sides;
        if (table?.type !== "ObjectExpression") return checkKind("reach", name, value);
        for (const side of table.properties) if (side.type === "Property") checkKind("reach", name, side.value);
        return;
      }
      // Dimmed because it cannot be used: `opacity: disabled ? 0.65 : 1`.
      if (name === "opacity" && value?.type === "ConditionalExpression" && (DISABLED.test(context.sourceCode.getText(value.test)) || (isOne(value.consequent) && fades(value.alternate)) || (isOne(value.alternate) && fades(value.consequent)))) {
        return checkKind("disabled", name, { ...value, alternate: null, consequent: isOne(value.consequent) ? value.alternate : value.consequent });
      }
      // `opacity: disabled && 0.3`, and `buttonDisabled: { opacity: 0.3 }` in a stylesheet.
      if (name === "opacity" && value?.type === "LogicalExpression" && fades(value.right)) return checkKind("disabled", name, value.right);
      if (/disabled$/i.test(name) && value?.type === "ObjectExpression") {
        for (const side of value.properties) if (side.type === "Property" && side.key.name === "opacity" && fades(side.value)) checkKind("disabled", `${name}.opacity`, side.value);
        return;
      }
      // A fixed strength: a drawing, a mark, a quieter line.
      const fixed = value?.type === "TSAsExpression" ? value.expression : value;
      if (name === "opacity" && fixed?.type === "Literal") return checkKind("strength", name, fixed);
      if (name === "boxShadow") {
        for (const node of literals(value)) if (node.value && node.value !== "none") report("shadow", `${name}: ${context.sourceCode.getText(node)}`, node);
        return;
      }
      if (name === "shadowOffset" && value?.type === "ObjectExpression") {
        for (const side of value.properties) if (side.type === "Property") checkKind("shadow", name, side.value);
        return;
      }
      const kind = kindOf(name);
      if (kind) checkKind(kind, name, value);
    };
    return {
      "ImportDeclaration[source.value='@/components/icons'] ImportSpecifier"(node) {
        icons.add(node.local.name);
      },
      // The feel of a tap is chosen in one file.
      "ImportDeclaration[source.value='expo-haptics']"(node) {
        report("haptic", "expo-haptics", node);
      },
      // alpha(colors.accent, 0.12). Fully clear and fully solid are fine.
      "CallExpression[callee.name='alpha'][arguments.length=2]"(node) {
        for (const strength of literals(node.arguments[1])) if (fades(strength)) report("tint", context.sourceCode.getText(node), strength);
      },
      Property(node) {
        if (node.computed || node.parent.type !== "ObjectExpression") return;
        if (HAIR.test(node.key.name)) {
          // `{ x: 0, y: 0, width: 1 }` is a share of a drawing, and a 1 by 1 box is only there for VoiceOver.
          const other = node.key.name === "width" ? "height" : "width";
          const box = node.parent.properties.some((p) => p.type === "Property" && (p.key.name === "x" || (p.key.name === other && p.value.type === "Literal" && p.value.value === node.value.value)));
          if (!box && node.value.type === "Literal") checkKind("hair", node.key.name, node.value);
        }
        check(node.key.type === "Identifier" ? node.key.name : String(node.key.value), node.value);
      },
      // A press with no activeOpacity fades to 0.2.
      "JSXOpeningElement[name.name='TouchableOpacity']"(node) {
        if (!node.attributes.some((a) => a.type === "JSXSpreadAttribute" || a.name.name === "activeOpacity")) report("unpressed", "TouchableOpacity's own press", node);
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        if (name === "className") context.report({ node, messageId: "className" });
        else if (name === "weight") checkKind("iconWeight", name, node.value);
        else if (name === "activeOpacity") checkKind("press", name, node.value);
        else if (name === "colors" && node.value?.expression?.type === "ArrayExpression") {
          for (const stop of node.value.expression.elements) checkKind("color", name, stop);
        } else if (COLOR_ATTRIBUTES.test(name)) checkKind("color", name, node.value);
        else if (name === "size") {
          const element = context.sourceCode.getText(node.parent.name);
          if (icons.has(element) || ICON.test(element)) checkKind("icon", name, node.value);
        }
        else check(name, node.value);
      },
      // A color under any other key, in an array or passed to a function.
      Literal(node) {
        if (typeof node.value === "string" && CSS_COLOR.test(node.value)) report("color", context.sourceCode.getText(node), node);
      },
      // CSS or HTML written as text.
      "TemplateLiteral:exit"(node) {
        const css = node.quasis.map((part) => part.value.raw).join("${}").replace(/\/\*[\s\S]*?\*\//g, "");
        const found = [CSS_COLOR, CSS_TYPE, ...CSS_VALUES].map((rule) => css.match(rule)).find(Boolean);
        if (found) report("css", found[0], node);
      },
      // Easing.out(Easing.quad), Easing.bezier(...). Easing.linear has only one meaning.
      "CallExpression[callee.object.name='Easing']"(node) {
        // Easing.out(Easing.back(2)): report the whole curve once.
        if (node.parent.type === "CallExpression" && node.parent.callee.object?.name === "Easing") return;
        context.report({
          node,
          messageId: "token",
          data: { value: context.sourceCode.getText(node), token: TOKENS.easing },
        });
      },
      // FadeIn.duration(400).delay(200)
      "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(duration|delay)$/]"(node) {
        check(node.callee.property.name, node.arguments[0]);
      },
      "CallExpression[callee.name='withDelay']"(node) {
        checkDelay("withDelay", node.arguments[0]);
      },
      // withTiming(1) runs for 300ms on a curve that is not ours.
      "CallExpression[callee.name='withTiming']"(node) {
        const timing = node.arguments[1];
        if (!timing) report("untimed", context.sourceCode.getText(node), node);
        else if (timing.type === "ObjectExpression" && !timing.properties.some((p) => p.type !== "Property" || p.key.name === "easing")) {
          report("curve", context.sourceCode.getText(node), node);
        }
      },
      "CallExpression[callee.name='withSpring'][arguments.length=1]"(node) {
        report("spring", context.sourceCode.getText(node), node);
      },
      // FadeIn.duration(...) with no curve runs on the library's.
      "CallExpression[callee.type='MemberExpression'][callee.property.name='duration']:exit"(node) {
        let chain = node;
        while (chain.parent.type === "MemberExpression" && chain.parent.parent.type === "CallExpression") chain = chain.parent.parent;
        const text = context.sourceCode.getText(chain);
        if (/^(Fade|Slide|Zoom|LinearTransition)/.test(text) && !/\.(easing|springify)\(/.test(text)) report("curve", text, node);
      },
      // entering={FadeIn} and entering={FadeIn.easing(...)}
      "JSXAttribute[name.name=/^(entering|exiting|layout)$/]"(node) {
        const text = node.value ? context.sourceCode.getText(node.value) : "";
        if (/\b(Fade|Slide|Zoom|LinearTransition)/.test(text) && !text.includes(".duration(")) report("untimed", text, node);
      },
      "MemberExpression[object.name='LayoutAnimation'][property.name='configureNext']"(node) {
        report("layout", context.sourceCode.getText(node), node);
      },
      "MemberExpression[object.name='Shadow']"(node) {
        report("tier", context.sourceCode.getText(node), node);
      },
    };
  },
};
