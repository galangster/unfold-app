// Turns the design page's WebGL sky into the Skia program. Usage: node scripts/sync-sky.mjs path/to/sky.js
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(process.argv[2], 'utf8');
let f = src.match(/const FRAG=`([\s\S]*?)`/)[1];
const must = (a, b) => { if (!f.includes(a)) throw new Error('The sky changed shape near: ' + a); f = f.replaceAll(a, b); };
const at = f.indexOf('float h(vec2 p)');
const names = [...f.slice(0, at).matchAll(/uniform (\w+) ([^;]+);/g)].flatMap((m) => m[2].split(',').map((n) => [m[1], n]));
f = f.slice(at);
// Skia allows no changeable globals, so the height the page keeps in one is worked out where it is used.
if (f.includes('\nfloat H;')) {
  must('\nfloat H;', '');
  must('(px*393.);H=R.y/(px*393.);', '(px*393.);float H=R.y/(px*393.);');
  const main = f.indexOf('void main(){');
  f = f.slice(0, main).replace(/\bH\b/g, '(R.y/(px*393.))') + f.slice(main);
}
must('void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/(px*393.);', 'half4 main(vec2 fc){\nvec2 p=fc/(px*393.);');
must('gl_FragCoord.xy', 'fc*3.');
must('gl_FragColor=vec4(clamp(c,0.,1.),1.);', 'float al=1.-fade.x*smoothstep(fade.y,fade.z,fc.y/px);\nreturn half4(half3(clamp(c,0.,1.)*al),half(al));');
// The app's finish wants a sun that grows more with the bloom than the design page's does.
must('(1.+bloom*.45)', '(1.+bloom*1.4)');
const head = [...names, ['vec3', 'fade']].map(([t, n]) => `uniform ${t} ${n};`).join('\n');
writeFileSync(new URL('../src/sky/shader.ts', import.meta.url),
  `// Made by scripts/sync-sky.mjs from the design page. Change the sky there, then run the script.\nexport const SKY = \`\n${head}\n${f}\n\`;\n`);
console.log(names.map((n) => n.join(' ')).join(', '));
