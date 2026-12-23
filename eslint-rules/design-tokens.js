/**
 * unfold/design-tokens — style values come from src/constants, not from the
 * keyboard. Reports a literal color, size, font or duration where a token
 * belongs, and any className (the app has no Tailwind theme).
 *
 * Zero and `transparent` are always fine. `width`, `height` and `borderWidth`
 * are layout facts rather than scale steps, so they are not checked.
 */

const SPACE = /^(padding|margin)(Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?$|^(gap|rowGap|columnGap)$/;
const RADIUS = /^border([A-Z][a-z]+)*Radius$/;
const COLOR = /(^|[a-z])color$/i;
const COLOR_ATTRIBUTES = /^(color|fill|stroke|stopColor|tintColor|placeholderTextColor|selectionColor|cursorColor)$/;
const COLOR_VALUE = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\(.*|white|black|red|green|blue|gr[ae]y)$/i;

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
};

function kindOf(name) {
  if (SPACE.test(name)) return "space";
  if (RADIUS.test(name)) return "radius";
  if (name === "fontSize" || name === "lineHeight" || name === "letterSpacing" || name === "fontFamily") return name;
  if (name === "shadowOpacity" || name === "shadowRadius" || name === "elevation") return "shadow";
  if (name === "duration") return "motion";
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
    const check = (name, value) => {
      const kind = kindOf(name);
      if (!kind) return;
      for (const node of literals(value)) {
        if (!isHandTyped(kind, node)) continue;
        context.report({
          node,
          messageId: "token",
          data: { value: `${name}: ${context.sourceCode.getText(node)}`, token: TOKENS[kind] },
        });
      }
    };
    return {
      Property(node) {
        if (node.computed || node.parent.type !== "ObjectExpression") return;
        check(node.key.type === "Identifier" ? node.key.name : String(node.key.value), node.value);
      },
      JSXAttribute(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        if (name === "className") context.report({ node, messageId: "className" });
        else if (COLOR_ATTRIBUTES.test(name)) {
          for (const literal of literals(node.value)) {
            if (isHandTyped("color", literal)) {
              context.report({
                node: literal,
                messageId: "token",
                data: { value: `${name}: ${context.sourceCode.getText(literal)}`, token: TOKENS.color },
              });
            }
          }
        }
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
      // FadeIn.duration(400)
      "CallExpression[callee.type='MemberExpression'][callee.property.name='duration']"(node) {
        for (const literal of literals(node.arguments[0])) {
          if (isHandTyped("motion", literal)) {
            context.report({
              node: literal,
              messageId: "token",
              data: { value: `duration(${context.sourceCode.getText(literal)})`, token: TOKENS.motion },
            });
          }
        }
      },
    };
  },
};
