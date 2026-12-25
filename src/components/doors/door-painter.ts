import type { SceneFrame, DoorFrame, LandFrame } from '@/lib/doors/scene';
import { LINE_BYTES, MOST_PARTS, SOLID_BYTES, type Model } from '@/lib/doors/model';
import { OPENINGS, type DoorPlace } from '@/lib/doors/openings';
import { HALF, poseAt, writeLens, writePose, writeStanding, type Pose } from '@/lib/doors/space';
import type { PathPage } from '@/lib/path-land';
import { DUST, FLOOR, FLOOR_LIGHTS, GLOW, LINES, PAGE_LAND, SKY, SOLID, WAY, WINDOWS } from './door-shaders';

type Gl = WebGL2RenderingContext;
type Uniform = number | readonly number[] | Float32Array;
interface Program { program: WebGLProgram; places: Map<string, { at: WebGLUniformLocation | null; type: number }> }

export type Channels = readonly [number, number, number];
interface Inks { line: Channels; light: Channels; page: Channels; warm: Channels }

/** One door, or the tower, on the graphics chip. */
interface Body {
  model: Model;
  solids: { corners: WebGLBuffer; order: WebGLBuffer };
  lines: WebGLBuffer;
  flat: WebGLBuffer;
  poses: Record<string, Pose>;
  parts: Float32Array;
}

const DUST_MOTES = 70;
const FULL_PAGE = [-1, -1, 1, -1, -1, 1, 1, 1];
/** A strip for one line: which side of it, and which end. */
const STRIP = [-1, 0, 1, 0, -1, 1, 1, 1];
const NO_TOUCH = [0, 0, 1];

/** Wraps a graphics call that hands back nothing when it fails. */
function made<T>(thing: T | null, name: string): T {
  if (!thing) throw new Error(`The graphics chip made no ${name}`);
  return thing;
}

/**
 * Draws what `TowerScene.frame` says. Everything it needs is on the graphics
 * chip after `add`, so a frame sends only places, light and time: some 280 calls
 * at rest and 380 while two sides are seen. It throws while it is being made if a
 * phone can't draw it; the page then goes without.
 */
export class DoorPainter {
  private programs: Record<'solid' | 'lines' | 'way' | 'clippedWay' | 'fullLand' | 'sky' | 'floor' | 'windows' | 'glow' | 'dust', Program>;
  private gone = false;
  private buffers: WebGLBuffer[] = [];
  private bodies = new Map<DoorPlace | 'tower', Body>();
  private readonly lens = new Float32Array(16);
  private readonly stand = new Float32Array(16);
  private flatPage: WebGLBuffer;
  private strip: WebGLBuffer;
  private motes: WebGLBuffer;
  private attributes = new Set<number>();
  private now: Program | null = null;

  constructor(private readonly gl: Gl, private readonly page: PathPage, inks: Inks, private readonly width: number, private readonly height: number) {
    this.programs = {
      solid: this.compile(SOLID),
      lines: this.compile(LINES),
      way: this.compile(WAY(false)),
      clippedWay: this.compile(WAY(true)),
      fullLand: this.compile(PAGE_LAND),
      sky: this.compile(SKY),
      floor: this.compile(FLOOR),
      windows: this.compile(WINDOWS),
      glow: this.compile(GLOW),
      dust: this.compile(DUST),
    };
    this.flatPage = this.buffer(gl.ARRAY_BUFFER, new Float32Array(FULL_PAGE));
    this.strip = this.buffer(gl.ARRAY_BUFFER, new Float32Array(STRIP));
    this.motes = this.buffer(gl.ARRAY_BUFFER, Float32Array.from({ length: DUST_MOTES * 4 }, (_, i) => {
      const s = Math.sin(i * 91.7 + 3.1) * 43758.5;
      return s - Math.floor(s);
    }));
    const px = page.width / width;
    for (const program of Object.values(this.programs)) {
      this.use(program, { u_px: px, u_line: inks.line, u_light: inks.light, u_page: inks.page, u_warm: inks.warm });
    }
    for (const land of [this.programs.way, this.programs.clippedWay, this.programs.fullLand]) {
      this.use(land, {
        u_size: [page.width, page.height], u_horizon: page.horizon, u_scale: page.scale, u_near: page.near, u_told: 1, u_way: 1, u_day: -1,
        u_at: [page.width / 2, page.height], u_from: [page.width / 2, page.height],
        u_touch0: NO_TOUCH, u_touch1: NO_TOUCH, u_touch2: NO_TOUCH, u_touch3: NO_TOUCH,
      });
    }
    this.use(this.programs.lines, { u_view: [width, height] });
    this.use(this.programs.sky, { u_size: [page.width, page.height] });
    this.clear(inks.page);
  }

  /** Gives back everything it took, so another one can draw on the same page. */
  dispose() {
    const { gl } = this;
    this.gone = true;
    this.only(0);
    for (const buffer of this.buffers) gl.deleteBuffer(buffer);
    for (const { program } of Object.values(this.programs)) gl.deleteProgram(program);
    this.buffers = [];
    this.bodies.clear();
  }

  has(name: DoorPlace | 'tower') { return this.bodies.has(name); }

  add(name: DoorPlace | 'tower', model: Model) {
    if (this.gone) return;
    const { gl } = this;
    if (model.parts.length > MOST_PARTS) throw new Error(`${name} has too many parts`);
    const poses = Object.fromEntries(model.parts.map((part) => [part.name, poseAt(part.at)]));
    const parts = new Float32Array(model.parts.length * 16);
    model.parts.forEach((part, index) => writePose(parts, index, poses[part.name]));
    this.bodies.set(name, {
      model,
      solids: { corners: this.buffer(gl.ARRAY_BUFFER, model.solidBytes), order: this.buffer(gl.ELEMENT_ARRAY_BUFFER, model.order) },
      lines: this.buffer(gl.ARRAY_BUFFER, model.lineBytes),
      flat: this.buffer(gl.ARRAY_BUFFER, name === 'tower' ? model.windowsAt : model.wayAt),
      poses,
      parts,
    });
  }

  paint(frame: SceneFrame) {
    if (this.gone) return;
    const { gl } = this;
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (frame.land) {
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.use(this.programs.fullLand, { ...landUniforms(frame.land), u_t: frame.seconds });
      this.drawPage();
      return;
    }
    writeLens(this.lens, frame.lens);
    const doors = frame.doors.filter((door) => this.bodies.has(door.place));
    for (const door of doors) this.pose(door, frame.seconds);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.use(this.programs.sky, {
      u_middle: [frame.middle, frame.horizon - 0.15 * frame.unit], u_t: frame.seconds, u_open: frame.sky.open, u_stars: frame.sky.stars, u_foot: frame.horizon,
    });
    this.drawPage();

    // Once lying in the dark floor, then the floor, then the tower itself.
    gl.enable(gl.BLEND);
    // The page stays solid: nothing behind it may shine through.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (frame.mirrored) {
      gl.enable(gl.DEPTH_TEST);
      this.drawStanding(frame, doors, -1);
      gl.disable(gl.DEPTH_TEST);
    }
    this.drawFloor(frame, doors);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    this.drawStanding(frame, doors, 1);
    this.drawAir(frame, doors);
  }

  /** Every part of a door where it is now. */
  private pose(door: DoorFrame, seconds: number) {
    const { model, poses, parts } = this.bodies.get(door.place)!;
    OPENINGS[door.place].move?.(poses, door.open, seconds, model.parts);
    model.parts.forEach(({ name }, index) => writePose(parts, index, poses[name]));
  }

  /** The tower and its doors: first the solids, then what is seen through them, then every line. */
  private drawStanding(frame: SceneFrame, doors: readonly DoorFrame[], mirror: 1 | -1) {
    const { gl } = this;
    const { lens: { y, z }, seconds: u_t, tower } = frame;
    const standing = [
      ...doors.map((door) => ({ body: this.bodies.get(door.place)!, x: door.x, z: door.z, turn: door.turn, deep: door.deep, dim: door.dim, lit: door.lit, lamp: door.lamp, open: door.open })),
      { body: this.bodies.get('tower'), x: 0, z: -HALF, turn: tower.turn, deep: 1, dim: tower.dim, lit: 0, lamp: [0, 1.35, 0.5], open: 0 },
    ];
    const shared = { u_lens: this.lens, u_t, u_mirror: mirror };

    gl.depthMask(true);
    this.use(this.programs.solid, { ...shared, u_eye: [0, y, z] });
    for (const { body, ...it } of standing) {
      if (!body) continue;
      this.useStand(it, body);
      this.attribute(body.solids.corners, 0, 3, gl.SHORT, true, SOLID_BYTES, 0);
      this.attribute(body.solids.corners, 1, 3, gl.BYTE, true, SOLID_BYTES, 8);
      this.attribute(body.solids.corners, 2, 2, gl.UNSIGNED_BYTE, false, SOLID_BYTES, 6);
      this.attribute(body.solids.corners, 3, 1, gl.UNSIGNED_BYTE, false, SOLID_BYTES, 11);
      this.only(4);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, body.solids.order);
      gl.drawElements(gl.TRIANGLES, body.model.indices, body.model.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    }

    if (mirror > 0) this.drawBehind(frame, doors);

    gl.depthMask(false);
    this.use(this.programs.lines, { ...shared, u_wide: 1.05 * (this.width / this.page.width) * Math.min(1.5, Math.max(0.55, frame.unit / 100)) });
    this.attribute(this.strip, 0, 2, gl.FLOAT, false, 8, 0);
    for (const { body, ...it } of standing) {
      if (!body) continue;
      this.useStand(it, body);
      this.attribute(body.lines, 1, 3, gl.SHORT, true, LINE_BYTES, 0, 1);
      this.attribute(body.lines, 2, 2, gl.UNSIGNED_BYTE, false, LINE_BYTES, 6, 1);
      this.attribute(body.lines, 3, 3, gl.SHORT, true, LINE_BYTES, 8, 1);
      this.only(4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, body.model.lines);
    }
    for (const index of [1, 2, 3]) gl.vertexAttribDivisor(index, 0);
  }

  private useStand(it: { x: number; z: number; turn: number; deep: number; dim: number; lit: number; lamp: readonly number[]; open: number }, body: Body) {
    writeStanding(this.stand, it.x, it.z, it.turn, it.deep);
    this.set({ u_stand: this.stand, u_part: body.parts, u_open: it.open, u_dim: it.dim, u_lit: it.lit, u_lamp: it.lamp });
  }

  /** The land behind each door, and the light in the tower's windows. */
  private drawBehind(frame: SceneFrame, doors: readonly DoorFrame[]) {
    const { gl } = this;
    const tower = this.bodies.get('tower');
    if (tower) {
      writeStanding(this.stand, 0, -HALF, frame.tower.turn);
      this.use(this.programs.windows, { u_lens: this.lens, u_stand: this.stand, u_lit: frame.tower.windows });
      this.attribute(tower.flat, 0, 3, gl.FLOAT, false, 12, 0);
      this.only(1);
      gl.drawArrays(gl.TRIANGLES, 0, tower.model.windows);
    }
    for (const door of doors) {
      const body = this.bodies.get(door.place)!;
      const { z, lifted = 0, fades = [90, 100], clips } = OPENINGS[door.place];
      writeStanding(this.stand, door.x, door.z, door.turn, door.deep);
      this.use(clips ? this.programs.clippedWay : this.programs.way, {
        ...landUniforms(door.land), u_t: frame.seconds, u_lens: this.lens, u_stand: this.stand, u_deep: z, u_lift: lifted,
        u_shift: [door.shift, 0], u_gain: door.gain, u_flood: door.flood, u_fades: fades, u_gap: door.gap,
      });
      this.attribute(body.flat, 0, 3, gl.FLOAT, false, 12, 0);
      this.only(1);
      gl.drawArrays(gl.TRIANGLES, 0, body.model.way);
    }
  }

  private drawFloor({ come, seconds }: SceneFrame, doors: readonly DoorFrame[]) {
    const near = doors.slice(-FLOOR_LIGHTS);
    const each = <T>(of: (door: DoorFrame) => readonly T[], none: T, size: number) => (
      Array.from({ length: FLOOR_LIGHTS }, (_, i) => (near[i] ? of(near[i]) : Array.from({ length: size }, () => none))).flat()
    );
    this.use(this.programs.floor, {
      u_lens: this.lens, u_t: seconds, u_come: come,
      u_door: each((door) => [door.x, door.z, Math.sin(door.turn), Math.cos(door.turn)], 0, 4),
      u_gap: each(({ floor }) => [...floor.gap, floor.strong], 0, 4),
      u_bars: each(({ floor }) => [floor.bars], 0, 1),
    });
    this.drawPage();
  }

  /** Light and dust before an open door, added to what is there. */
  private drawAir({ seconds, unit, lens }: SceneFrame, doors: readonly DoorFrame[]) {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const door of doors) {
      if (door.glow < 0.004 && door.dust < 0.004) continue;
      writeStanding(this.stand, door.x, door.z, door.turn);
      this.use(this.programs.glow, { u_lens: this.lens, u_stand: this.stand, u_lit: door.glow });
      this.drawPage();
      if (door.dust < 0.004) continue;
      this.use(this.programs.dust, { u_lens: this.lens, u_stand: this.stand, u_lit: door.dust, u_t: seconds, u_dot: (this.width / this.page.width) * unit * lens.z / 30 });
      this.attribute(this.motes, 0, 4, gl.FLOAT, false, 16, 0);
      this.only(1);
      gl.drawArrays(gl.POINTS, 0, DUST_MOTES);
    }
  }

  private drawPage() {
    const { gl } = this;
    this.attribute(this.flatPage, 0, 2, gl.FLOAT, false, 8, 0);
    this.only(1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ── The graphics chip ──

  private clear([r, g, b]: Channels) {
    const { gl } = this;
    gl.clearColor(r, g, b, 1);
    gl.depthFunc(gl.LEQUAL);
  }

  private buffer(kind: number, bytes: ArrayBufferView) {
    const { gl } = this;
    const buffer = made(gl.createBuffer(), 'buffer');
    this.buffers.push(buffer);
    gl.bindBuffer(kind, buffer);
    gl.bufferData(kind, bytes, gl.STATIC_DRAW);
    return buffer;
  }

  private attribute(buffer: WebGLBuffer, index: number, size: number, type: number, shares: boolean, stride: number, offset: number, divisor = 0) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (!this.attributes.has(index)) gl.enableVertexAttribArray(index);
    this.attributes.add(index);
    gl.vertexAttribPointer(index, size, type, shares, stride, offset);
    gl.vertexAttribDivisor(index, divisor);
  }

  /** Lists left on from another drawing would be read past their end. */
  private only(count: number) {
    for (const index of this.attributes) {
      if (index < count) continue;
      this.gl.disableVertexAttribArray(index);
      this.attributes.delete(index);
    }
  }

  private compile({ vertex, fragment }: { vertex: string; fragment: string }): Program {
    const { gl } = this;
    const program = made(gl.createProgram(), 'program');
    const shaders: WebGLShader[] = [];
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = made(gl.createShader(kind), 'shader');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`A door shader failed: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(program, shader);
      shaders.push(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`A door shader failed: ${gl.getProgramInfoLog(program)}`);
    // The program keeps what it was made from.
    for (const shader of shaders) gl.deleteShader(shader);
    const places: Program['places'] = new Map();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const found = gl.getActiveUniform(program, i);
      if (found) places.set(found.name.replace('[0]', ''), { at: gl.getUniformLocation(program, found.name), type: found.type });
    }
    return { program, places };
  }

  private use(program: Program, uniforms: Record<string, Uniform>) {
    this.gl.useProgram(program.program);
    this.now = program;
    this.set(uniforms);
  }

  /** What a shader doesn't ask for is left out. */
  private set(uniforms: Record<string, Uniform>) {
    const { gl } = this;
    for (const name in uniforms) {
      const place = this.now?.places.get(name);
      if (!place) continue;
      const value = uniforms[name];
      if (typeof value === 'number') gl.uniform1f(place.at, value);
      else if (place.type === gl.FLOAT) gl.uniform1fv(place.at, value);
      else if (place.type === gl.FLOAT_VEC2) gl.uniform2fv(place.at, value);
      else if (place.type === gl.FLOAT_VEC3) gl.uniform3fv(place.at, value);
      else if (place.type === gl.FLOAT_VEC4) gl.uniform4fv(place.at, value);
      else gl.uniformMatrix4fv(place.at, false, value);
    }
  }
}

const landUniforms = (land: LandFrame) => ({ u_calm: land.calm, u_peak: land.peak, u_dawn: land.dawn, u_sky: land.sky, u_rain: land.rain, u_sun: land.sun });
