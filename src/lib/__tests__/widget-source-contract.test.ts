import * as fs from 'fs';
import * as path from 'path';

const repoRoot = path.join(__dirname, '../../..');
const widgetDir = path.join(repoRoot, 'src/widgets/ios');
const read = (name: string) => fs.readFileSync(path.join(widgetDir, name), 'utf-8');

// Widgets on the Home Screen paint their own palette for the system color scheme.
const WIDGET_FILES = ['UnfoldStreak.tsx', 'UnfoldToday.tsx', 'UnfoldDashboard.tsx', 'UnfoldVerse.tsx', 'UnfoldPrayers.tsx'];
// The URL must be defined INSIDE the 'widget' function (runtime contract) and
// applied via widgetURL(deepLink) on the root of each returned hierarchy.
const DEEP_LINK_DECL = "const deepLink = 'unfold://(tabs)/(today)';";

describe('widget source contracts (RT-WIDGETS-3, RT-WIDGETS-4)', () => {
  // "Prayer lights" leads to the wall of prayers instead (widget-unfold-prayers.test.tsx).
  it.each(WIDGET_FILES.slice(0, 4))('%s declares the Today-tab deep link inside the widget body', (file) => {
    const src = read(file);
    const directive = src.indexOf("'widget';");
    const decl = src.indexOf(DEEP_LINK_DECL);
    expect(directive).toBeGreaterThan(-1);
    expect(decl).toBeGreaterThan(directive); // declared AFTER the directive = inside the fn
  });

  it.each(WIDGET_FILES)('%s has no hardcoded dark background', (file) => {
    expect(read(file)).not.toContain("background('#0A0A0A')");
  });

  it.each(WIDGET_FILES)('%s adapts to the system color scheme', (file) => {
    const src = read(file);
    const directive = src.indexOf("'widget';");
    const schemeCheck = src.indexOf("environment.colorScheme === 'light'");
    expect(directive).toBeGreaterThan(-1);
    // palette must be computed INSIDE the serialized function body (after the directive)
    expect(schemeCheck).toBeGreaterThan(directive);
  });

  it.each(WIDGET_FILES)('%s dark palette is unchanged from the shipped values', (file) => {
    const src = read(file);
    expect(src).toContain("'#0A0A0A'"); // still present — as the dark token value
    expect(src).toContain("'#F5F0EB'");
    expect(src).toContain("'#C8A55C'");
  });

  // Lock Screen widgets render in the system's vibrant mode: hierarchical styles only.
  it.each(WIDGET_FILES)('%s has no fixed color before its Home Screen part', (file) => {
    const src = read(file);
    const lock = src.slice(src.indexOf("'widget';"), src.indexOf('const isPainted'));
    expect(lock).toContain("family === 'accessoryCircular'");
    expect(lock).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|rgba\(/);
    expect(lock).toContain("foregroundStyle({ type: 'hierarchical', style: 'primary' })");
    const secondary = "foregroundStyle({ type: 'hierarchical', style: 'secondary' })";
    // "Prayer lights" has a single line there.
    if (file !== 'UnfoldPrayers.tsx') expect(lock).toContain(secondary);
  });
});

describe('widget-bridge timeline contract (RT-WIDGETS-5)', () => {
  const bridge = fs.readFileSync(
    path.join(repoRoot, 'src/lib/widget-bridge.ts'),
    'utf-8'
  );

  it('pushes multi-entry timelines, never single snapshots', () => {
    expect(bridge).toContain('buildWidgetTimelineEntries');
    expect(bridge.split('.updateTimeline(entries').length - 1).toBe(4);
    expect(bridge).not.toContain('updateSnapshot(');
  });
});

// ios/ is committed and prebuild never runs, so each widget is registered by
// hand in five places. The Swift checks mirror the expo-widgets plugin's own
// generator, so a future prebuild would produce the same files.
describe('widget registration (hand-maintained ios/, no prebuild)', () => {
  type WidgetEntry = {
    name: string;
    displayName: string;
    description: string;
    supportedFamilies?: string[];
    ios?: { supportedFamilies?: string[]; contentMarginsDisabled?: boolean };
  };
  const appJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'app.json'), 'utf-8'));
  const widgets: WidgetEntry[] = appJson.expo.plugins.find(
    (p: unknown) => Array.isArray(p) && p[0] === 'expo-widgets'
  )[1].widgets;
  const targetDir = path.join(repoRoot, 'ios/ExpoWidgetsTarget');
  const indexSwift = fs.readFileSync(path.join(targetDir, 'index.swift'), 'utf-8');
  const pbxproj = fs.readFileSync(
    path.join(repoRoot, 'ios/Unfold.xcodeproj/project.pbxproj'),
    'utf-8'
  );
  const bridge = fs.readFileSync(path.join(repoRoot, 'src/lib/widget-bridge.ts'), 'utf-8');
  const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

  it.each([
    ['UnfoldVerse', 'The hours', 'The light of your day, with a verse for each part of it.'],
    ['UnfoldToday', 'Your sky', 'Every day you read adds a star to a picture from scripture.'],
    ['UnfoldDashboard', 'By heart', 'A verse that hides a few more words as you learn it.'],
    ['UnfoldStreak', 'The lamp', 'One light, and the way back to where you left off.'],
    ['UnfoldPrayers', 'Prayer lights', 'A lamp for each of your prayers. Tap it as you pray.'],
  ])('declares %s for the Home Screen and the Lock Screen, on iOS only', (name, displayName, description) => {
    expect(widgets.find((w) => w.name === name)).toEqual({
      name,
      displayName,
      description,
      ios: {
        supportedFamilies: ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryInline', 'accessoryRectangular', 'accessoryCircular'],
        contentMarginsDisabled: true,
      },
      android: null,
    });
  });

  // The plugin's generator knows neither the full page of iOS 27 nor a widget
  // that draws over pictures, so a prebuild would lose what this checks.
  it.each([
    ['UnfoldVerse', 'HoursProvider', 'Hours'],
    ['UnfoldToday', 'StoredProvider', 'Sky'],
    ['UnfoldDashboard', 'KeptProvider', 'Heart'],
    ['UnfoldStreak', 'StoredProvider', 'Lamp'],
    ['UnfoldPrayers', 'KeptProvider', 'Prayers'],
  ])('%s keeps its own timeline, its full page and its drawings', (name, provider, folder) => {
    const swift = fs.readFileSync(path.join(targetDir, `${name}.swift`), 'utf-8');
    expect(swift).toContain(`provider: ${provider}(name: name)`);
    expect(swift).toMatch(/if #available\(iOS 27\.0, \*\) \{\s*families\.append\(\.systemExtraLargePortrait\)/);
    expect(swift).toContain('.contentMarginsDisabled()');
    expect(swift).toContain(`PictureView(entry: entry, folder: "${folder}"`);
    expect(count(pbxproj, `/* ${folder} in Resources */`)).toBe(2);
    expect(count(pbxproj, `/* ${folder} */`)).toBe(3);
  });

  it('tells the layout when iOS covers what is private, since VoiceOver would still say it', () => {
    const swift = fs.readFileSync(path.join(targetDir, 'PictureWidget.swift'), 'utf-8');
    expect(swift).toContain('values["redacted"] = environment.redactionReasons.contains(.privacy)');
  });

  it('draws By heart and Prayer lights anew at midnight, however late iOS reloads it', () => {
    const swift = fs.readFileSync(path.join(targetDir, 'PictureWidget.swift'), 'utf-8');
    expect(swift).toContain('PictureEntry(date: midnight, size: entry.size, stored: entry.stored)');
    expect(swift).toContain('Timeline(entries: [entry, tomorrow], policy: .atEnd)');
  });

  it('has the view that all of those draw with', () => {
    expect(count(pbxproj, '/* PictureWidget.swift in Sources */')).toBe(2);
    expect(count(pbxproj, '/* PictureWidget.swift */')).toBe(3);
  });

  describe.each(widgets.map((w) => [w.name, w] as const))('%s', (name, widget) => {
    it('has a Swift widget whose kind, name, description and families match app.json', () => {
      const swift = fs.readFileSync(path.join(targetDir, `${name}.swift`), 'utf-8');
      const families = widget.ios?.supportedFamilies ?? widget.supportedFamilies ?? [];
      expect(families.length).toBeGreaterThan(0);
      expect(swift).toContain(`struct ${name}: Widget {`);
      expect(swift).toContain(`let name: String = "${name}"`);
      expect(swift).toContain(`.configurationDisplayName(${JSON.stringify(widget.displayName)})`);
      expect(swift).toContain(`.description(${JSON.stringify(widget.description)})`);
      expect(swift).toContain(`[.${families.join(', .')}]`);
      expect(swift).toContain('.supportedFamilies(');
    });

    it('is in the widget bundle and in the extension target sources', () => {
      expect(indexSwift).toContain(`    ${name}()\n`);
      // PBXBuildFile entry + Sources build phase entry
      expect(count(pbxproj, `/* ${name}.swift in Sources */`)).toBe(2);
      // PBXFileReference entry + the build file's fileRef + ExpoWidgetsTarget group child
      expect(count(pbxproj, `/* ${name}.swift */`)).toBe(3);
    });

    it('has a JS layout that the bridge registers and feeds', () => {
      expect(read(`${name}.tsx`)).toContain(`createWidget('${name}',`);
      expect(bridge).toContain(`from '@/widgets/ios/${name}';`);
      expect(bridge).toContain(`${name}Widget.updateTimeline(`);
    });
  });
});
