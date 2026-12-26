// What the drawings behind the widgets share. Each page here has a scene of its own.
// look: 0 dark, 1 light, 2 glass (white strokes on nothing, for tinted and clear Home Screens).
const HEAD = `precision highp float;
uniform vec2 u_size; uniform float u_px, u_look; uniform vec3 u_tone; uniform float u_k; uniform float u_seed;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ink(float d,float w){return clamp((w*.5+u_px*.5-d)/u_px,0.,1.);}
float comet(float s,float t){float p=fract(s);return pow(p,t)*(1.-smoothstep(.92,1.,p));}
float ease(float a,float b,float x){return smoothstep(a,b,x);}
vec4 lay(float glow,float core,float line){
  glow=clamp(glow,0.,1.);core=clamp(core,0.,1.);line=clamp(line,0.,1.);
  float g=(h1(gl_FragCoord.xy*.731)-.5)*1.6/255.;
  // 85 steps look the same as 255 and store in two thirds of the room.
  if(u_look>1.5){float a=floor(clamp(glow*.34+core*.9+line*.95,0.,1.)*85.+.5)/85.;return vec4(vec3(a),a);}
  vec3 c;
  if(u_look>.5){c=vec3(.980,.969,.949);c=mix(c,mix(vec3(.95,.82,.55),u_tone,.35),glow*.85);c=mix(c,vec3(1.,.99,.95),core);c=mix(c,u_tone*vec3(.74,.68,.55),line*.72);}
  else{c=vec3(.0392);c=mix(c,u_tone*.80,glow);c=mix(c,mix(vec3(1.,.96,.88),u_tone,.12),core);c=mix(c,mix(u_tone,vec3(1.,.93,.78),.28),line);}
  return vec4(c+g,1.);
}
float stars(vec2 p,float cell,float some){
  vec2 g=floor(p/cell);vec2 c=(g+.25+.5*vec2(h1(g+u_seed),h1(g+7.+u_seed)))*cell;float d=length(p-c);
  float m=pow(h1(g+11.),4.);return step(some,h1(g+3.))*(ink(d,.9+m*1.1)*(.22+m*.7)+exp(-d*d/(2.+m*5.))*m*.35);
}
`;

/**
 * Points wide and high, and pixels to a point. WidgetKit refuses a widget whose
 * pictures cover too many pixels, so each stays under 600,000.
 */
const SIZES = { s: [170, 170, 3], m: [364, 170, 2.95], l: [364, 382, 2.07], x: [364, 594, 1.66] };

/** Makes a painter for a scene: it draws one picture of a size and gives it back as a data URL. */
function painter(scene) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: true, antialias: false });
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, HEAD + scene]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return (size, look, uniforms) => {
    const [w, h, density] = SIZES[size];
    const all = { u_size: [w, h], u_px: [1 / density], u_look: [look], u_seed: [0], ...uniforms };
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const [name, value] of Object.entries(all)) {
      // A list of numbers or of pairs goes to an array of the shader.
      const many = Array.isArray(value[0]) || value.length > 4;
      const wide = Array.isArray(value[0]) ? value[0].length : many ? 1 : value.length;
      gl[`uniform${wide}fv`](gl.getUniformLocation(program, name), value.flat());
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas.toDataURL('image/webp', 0.92);
  };
}
