import * as fs from 'fs';
import * as path from 'path';

const source = fs.readFileSync(path.join(__dirname, '../../app/how-it-works.tsx'), 'utf8');
const screen = source.slice(source.indexOf('function HowItWorksPages'));

describe('how-it-works ground', () => {
  it('paints the dark ground its dark copy needs in the light theme', () => {
    expect(source).toContain('<AlwaysDarkTheme>');
    expect(screen).toContain('<View style={[styles.fill, { backgroundColor: colors.background }]}>');
    expect(screen).not.toContain("backgroundColor: 'transparent'");
  });
});
