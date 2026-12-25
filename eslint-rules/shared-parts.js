/**
 * unfold/shared-parts — a screen is built from components/ui, not from the
 * parts React Native ships. The library's own field has no caret color, its
 * switch is green, its spinner is gray and its press fades to 0.2, so each one
 * used directly is a place where the app stops looking like itself.
 *
 * Using one as a type (`useRef<TextInput>(null)`) is fine.
 *
 * Options: { allow: ["Modal"] } for a file that has a reason. eslint.config.js
 * lists those files with the reason beside each.
 */

const TOUCH = "PressScale, PressFade for a full-width row, or GesturePressFade where the gesture library must own the press";
const PARTS = {
  "react-native-gesture-handler": {
    TouchableOpacity: TOUCH,
    TouchableHighlight: TOUCH,
    TouchableWithoutFeedback: TOUCH,
    TouchableNativeFeedback: TOUCH,
    Pressable: TOUCH,
    RectButton: TOUCH,
    BorderlessButton: TOUCH,
    BaseButton: TOUCH,
    TextInput: "Input or WritingField",
    Switch: "Toggle",
  },
  "react-native": {
    Text: "AppText (or AnimatedText)",
    TextInput: "Input for a boxed field, or WritingField for writing that is the page",
    TouchableOpacity: "Button, Chip, OptionRow or OptionCard; else PressScale, or PressFade for a full-width row",
    TouchableHighlight: "PressFade",
    TouchableWithoutFeedback: "TapAway around a sheet, or PressFade",
    TouchableNativeFeedback: "PressFade",
    Pressable: "PressScale, PressFade for a full-width row, or TapAway around a sheet",
    Button: "Button from components/ui",
    ActivityIndicator: "Spinner",
    Switch: "Toggle",
    Modal: "Sheet, or SheetFrame when the sheet needs its own header",
    Alert: "showDialog from @/lib/dialog, which takes the same arguments",
  },
  "expo-blur": { BlurView: "GlassSurface" },
};
/** Whole libraries that one file wraps for the rest of the app. Their types are free to use. */
const WRAPPED = [
  { library: /^(phosphor-react-native|lucide-react-native|@expo\/vector-icons)(\/|$)/, home: "components/icons.ts", part: "an icon" },
  { library: /^@react-native-community\/slider(\/|$)/, home: "components/ui/Slider.tsx", part: "Slider" },
];
/** Used by calling it (`Alert.alert()`), so reading a member of it is using it. */
const CALLED = new Set(["Alert"]);
/** Pressing a lone X closes something, and one part does that. */
const TOUCHABLE = /^(PressScale|PressFade|GesturePressFade|Pressable|Touchable\w+)$/;
/** The height and corner of the floating family. Reading them elsewhere means one more was drawn by hand. */
const FLOATING = new Set(["Layer.toast", "Corner.toast"]);
const FLOATS_HERE = /src\/components\/ui\//;
const ANIMATED_FROM = new Set(["react-native-reanimated", "react-native"]);
/** `Animated.Text` is a part of its own; `Animated.View` is not. */
const ANIMATED = { Text: "AnimatedText" };

module.exports = {
  meta: {
    type: "problem",
    docs: { description: "Require the shared components where one exists" },
    schema: [{ type: "object", properties: { allow: { type: "array", items: { type: "string" } } }, additionalProperties: false }],
    messages: { part: "{{name}} is the library's own. Use {{part}}, from components/ui.", close: "A lone X is a CloseButton, from components/ui.", floating: "{{name}} belongs to the floating family. Use Toast, FloatingBar, Tip, Menu or FloatingSurface, from components/ui.", wrapped: "{{library}} is used in one place only. Use {{part}} from @/{{home}}." },
  },
  create(context) {
    const { sourceCode } = context;
    const allow = new Set(context.options[0]?.allow);
    const report = (node, name, part) => context.report({ node, messageId: "part", data: { name, part } });
    /** `<Modal>` and `createAnimatedComponent(Modal)` draw it. A type does not, and neither does `TextInput.State`. */
    const draws = ({ identifier: { parent } }) => !/^TS(TypeReference|TypeQuery|QualifiedName|InterfaceHeritage|ClassImplements)$/.test(parent.type) && parent.type !== "MemberExpression";
    const inUi = FLOATS_HERE.test(context.filename.replaceAll("\\", "/"));
    /** What a namespace gives: `RN.Modal`, `RN["Modal"]`, `<RN.Modal>`, `const { Modal } = RN`. */
    const taken = (identifier) => {
      const { parent } = identifier;
      if (parent.type === "MemberExpression") return parent.parent.type === "MemberExpression" && parent.parent.object === parent && !CALLED.has(parent.property.name) ? [] : [parent.computed ? parent.property.value : parent.property.name];
      if (parent.type === "JSXMemberExpression") return parent.parent.type === "JSXClosingElement" ? [] : [parent.property.name];
      if (parent.type === "VariableDeclarator" && parent.id.type === "ObjectPattern" && parent.init === identifier) return parent.id.properties.map((p) => p.key?.name);
      return [];
    };
    const animated = new Set(["Animated"]);
    /** An import or re-export of a wrapped library, anywhere but in the file that wraps it. */
    const checkWrapped = (node, kind) => {
      const library = node.source.value;
      const wrapped = WRAPPED.find((entry) => entry.library.test(library));
      if (!wrapped || context.filename.replaceAll("\\", "/").endsWith(`src/${wrapped.home}`)) return;
      if (node[kind] === "type" || (node.specifiers?.length && node.specifiers.every((s) => s[kind] === "type"))) return;
      context.report({ node, messageId: "wrapped", data: { library, part: wrapped.part, home: wrapped.home.replace(/\.tsx?$/, "") } });
    };
    return {
      ExportAllDeclaration: (node) => checkWrapped(node, "exportKind"),
      "ExportNamedDeclaration[source]"(node) {
        checkWrapped(node, "exportKind");
        const parts = PARTS[node.source.value];
        if (!parts || node.exportKind === "type") return;
        for (const { local, exportKind } of node.specifiers) if (exportKind !== "type" && Object.hasOwn(parts, local.name) && !allow.has(local.name)) report(node, local.name, parts[local.name]);
      },
      ImportDeclaration(node) {
        checkWrapped(node, "importKind");
        if (ANIMATED_FROM.has(node.source.value)) {
          for (const s of node.specifiers) {
            if (s.imported?.name === "Animated" || (s.type === "ImportDefaultSpecifier" && node.source.value === "react-native-reanimated")) animated.add(s.local.name);
          }
        }
        const parts = PARTS[node.source.value];
        if (!parts || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") {
            for (const { identifier } of sourceCode.getDeclaredVariables(specifier)[0].references) {
              for (const name of taken(identifier)) if (Object.hasOwn(parts, name) && !allow.has(name)) report(identifier, name, parts[name]);
            }
            continue;
          }
          const name = specifier.imported?.name;
          if (specifier.importKind === "type" || !Object.hasOwn(parts, name) || allow.has(name)) continue;
          const seen = new Set();
          for (const reference of sourceCode.getDeclaredVariables(specifier)[0].references) {
            const { identifier } = reference;
            const closing = identifier.parent.type === "JSXClosingElement";
            if (closing || seen.has(identifier) || !(draws(reference) || (CALLED.has(name) && identifier.parent.type === "MemberExpression"))) continue;
            seen.add(identifier);
            report(identifier, name, parts[name]);
          }
        }
      },
      /** `<Button icon={<XIcon />} />` is the same button in another form. */
      "JSXAttribute[name.name='icon'] > JSXExpressionContainer > JSXElement"(node) {
        const button = node.parent.parent.parent;
        const wordless = button.attributes.some((a) => a.name?.name === "variant" && a.value?.value === "icon");
        if (!inUi && !allow.has("CloseButton") && wordless && /^X(Icon)?$/.test(node.openingElement.name.name)) context.report({ node: button, messageId: "close" });
      },
      JSXElement(node) {
        if (inUi || allow.has("CloseButton") || !TOUCHABLE.test(node.openingElement.name.name)) return;
        const inside = node.children.filter((child) => !(child.type === "JSXText" && !child.value.trim()) && child.expression?.type !== "JSXEmptyExpression");
        if (inside.length === 1 && inside[0].type === "JSXElement" && /^X(Icon)?$/.test(inside[0].openingElement.name.name)) context.report({ node: node.openingElement, messageId: "close" });
      },
      MemberExpression(node) {
        const name = `${node.object.name}.${node.property.name}`;
        if (!inUi && !node.computed && FLOATING.has(name)) context.report({ node, messageId: "floating", data: { name } });
      },
      "JSXOpeningElement > JSXMemberExpression"(node) {
        const part = animated.has(node.object.name) && ANIMATED[node.property.name];
        if (part && !allow.has(`Animated.${node.property.name}`)) report(node, `Animated.${node.property.name}`, part);
      },
    };
  },
};
