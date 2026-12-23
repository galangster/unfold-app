/**
 * unfold/design-tokens — style values come from src/constants, not from the
 * keyboard. Reports a literal color, size, font or duration where a token
 * belongs, and any className (the app has no Tailwind theme). A color counts
 * wherever it is typed: under any key, in a gradient array, or inside CSS text.
 *
 * Zero and `transparent` are always fine. `width`, `height` and `borderWidth`
 * are layout facts rather than scale steps, so they are not checked.
 */

const SPACE = /^(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?$|^(gap|rowGap|columnGap)$/;
const RADIUS = /^border([A-Z][a-z]+)*Radius$/;
const COLOR = /(^|[a-z])color$/i;
const COLOR_ATTRIBUTES = /^(color|fill|stroke|stopColor|tintColor|placeholderTextColor|selectionColor|cursorColor)$/;
/** `size` is a type of scale step only on an icon or a spinner. */
const ICON = /icon$|^(IconComponent|ActivityIndicator)$/i;
const COLOR_VALUE = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\(.*|white|black|red|green|blue|gr[ae]y)$/i;

const CSS_COLOR = /#[0-9a-f]{6}\b|\brgba?\(\s*\d/i;
/** Points are print sizes, so only px counts. */
const CSS_TYPE = /\bfont-size:\s*[\d.]+px/i;
/** withDelay(200, ...) and entering.delay(200). Zero and one frame are fine. */
const FRAME_MS = 16;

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
  press: "PressOpacity in constants/spacing",
  icon: "IconSize in constants/spacing",
  css: "the theme, WebFontStack and FontSize, through ${}",
};

function kindOf(name) {
  if (SPACE.test(name)) return "space";
  if (RADIUS.test(name)) return "radius";
  if (name === "fontSize" || name === "lineHeight" || name === "letterSpacing" || name === "fontFamily") return name;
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
      return node.operator === "+" || node.operator === "-" ? [...literals(node.left), ...literals(node.right)] : [];
    case "JSXExpressionContainer":
      return literals(node.expression);
    case "CallExpression":
      // alpha('#fff', 0.1) is still a typed-in color.
      return node.callee.type === "Identifier" && node.callee.name === "alpha" ? literals(node.arguments[0]) : [];
    default:
      return [];
  }
}

function isHandTyped(kind, node) {
  if (node.type === "TemplateLiteral") {
    return kind === "color" && /^(#|rgba?\(\s*\d)/i.test(node.quasis[0].value.raw);
  }
  if (kind === "color") return typeof node.value === "string" && COLOR_VALUE.test(node.value);
  if (kind === "fontFamily") return typeof node.value === "string";
  if (kind === "delay") return typeof node.value === "number" && node.value > FRAME_MS;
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
    const checkKind = (kind, name, value) => {
      for (const node of literals(value)) {
        if (isHandTyped(kind, node)) report(kind, `${name}: ${context.sourceCode.getText(node)}`, node);
      }
    };
    const check = (name, value) => {
      const kind = kindOf(name);
      if (kind) checkKind(kind, name, value);
    };
    return {
      "ImportDeclaration[source.value='@/components/icons'] ImportSpecifier"(node) {
        icons.add(node.local.name);
      },
      Property(node) {
        if (node.computed || node.parent.type !== "ObjectExpression") return;
        check(node.key.type === "Identifier" ? node.key.name : String(node.key.value), node.value);
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        if (name === "className") context.report({ node, messageId: "className" });
        else if (name === "activeOpacity") checkKind("press", name, node.value);
        else if (COLOR_ATTRIBUTES.test(name)) checkKind("color", name, node.value);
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
        const css = node.quasis.map((part) => part.value.raw).join("${}");
        const found = css.match(CSS_COLOR) ?? css.match(CSS_TYPE);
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
        checkKind("delay", "withDelay", node.arguments[0]);
      },
    };
  },
};
