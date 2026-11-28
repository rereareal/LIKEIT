/**
 * canvasFx.ts —— 克制的画室微光背景 + 概览页轻度 3D 透视
 * 去掉高饱和紫蓝渐变，改用中性暖石/炭黑光影；正文卡片不做干扰阅读的追光动画。
 */

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_dark;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  vec2 p = uv * 2.0 - 1.0;
  p.x *= u_res.x / max(u_res.y, 1.0);

  vec2 m = u_mouse * 2.0 - 1.0;
  m.x *= u_res.x / max(u_res.y, 1.0);
  float dist = length(p - m);

  float t = u_time * 0.06;
  float wave = noise(p * 1.1 + vec2(t, -t * 0.6));
  float softLight = exp(-dist * dist * 1.4);

  // 浅色：克制的画廊暖白与微灰纸面光感
  vec3 lBase = vec3(0.961, 0.961, 0.957);
  vec3 lTint = vec3(0.935, 0.941, 0.949);
  vec3 lHigh = vec3(0.988, 0.988, 0.984);
  vec3 lightCol = mix(lBase, lTint, smoothstep(0.25, 0.85, wave));
  lightCol = mix(lightCol, lHigh, softLight * 0.45);

  // 深色：纯粹炭黑与低饱和石墨微光
  vec3 dBase = vec3(0.047, 0.049, 0.055);
  vec3 dTint = vec3(0.078, 0.084, 0.098);
  vec3 dHigh = vec3(0.115, 0.125, 0.145);
  vec3 darkCol = mix(dBase, dTint, smoothstep(0.25, 0.85, wave));
  darkCol = mix(darkCol, dHigh, softLight * 0.35);

  gl_FragColor = vec4(mix(lightCol, darkCol, u_dark), 1.0);
}
`;

export interface CanvasFXController {
  setActive(active: boolean): void;
}

export function initCanvasFX(): CanvasFXController {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const canvas = document.getElementById('ambient-bg') as HTMLCanvasElement | null;

  let active = false;
  let rafId = 0;
  let targetMX = 0.5;
  let targetMY = 0.5;
  let curMX = 0.5;
  let curMY = 0.5;

  window.addEventListener('pointermove', e => {
    targetMX = e.clientX / Math.max(window.innerWidth, 1);
    targetMY = 1 - e.clientY / Math.max(window.innerHeight, 1);

    if (reducedMotion || !document.body.classList.contains('overview')) return;
    const target = e.target as HTMLElement | null;
    const slide = target?.closest<HTMLElement>('body.overview .slide');
    if (slide) {
      const rect = slide.getBoundingClientRect();
      const rx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
      const ry = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
      slide.style.setProperty('--mx', `${rx.toFixed(1)}%`);
      slide.style.setProperty('--my', `${ry.toFixed(1)}%`);
      const nx = (rx - 50) / 50;
      const ny = (ry - 50) / 50;
      slide.style.setProperty('--tilt-x', `${(-ny * 4.5).toFixed(2)}deg`);
      slide.style.setProperty('--tilt-y', `${(nx * 4.5).toFixed(2)}deg`);
    }
  }, { passive: true });

  document.addEventListener('pointerout', e => {
    const target = e.target as HTMLElement | null;
    const slide = target?.closest<HTMLElement>('body.overview .slide');
    if (slide && !slide.contains(e.relatedTarget as Node | null)) {
      slide.style.setProperty('--tilt-x', '0deg');
      slide.style.setProperty('--tilt-y', '0deg');
    }
  }, { passive: true });

  if (!canvas || reducedMotion) {
    return {
      setActive(on: boolean) {
        if (canvas) canvas.classList.toggle('is-active', on);
      },
    };
  }

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) {
    return {
      setActive(on: boolean) {
        canvas.classList.toggle('is-active', on);
      },
    };
  }

  const compile = (type: number, src: string): WebGLShader | null => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return { setActive: () => {} };

  const prog = gl.createProgram();
  if (!prog) return { setActive: () => {} };
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return { setActive: () => {} };
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'u_res');
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uMouse = gl.getUniformLocation(prog, 'u_mouse');
  const uDark = gl.getUniformLocation(prog, 'u_dark');

  const resize = () => {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.5;
    const w = Math.max(1, Math.floor(window.innerWidth * scale));
    const h = Math.max(1, Math.floor(window.innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };

  window.addEventListener('resize', resize, { passive: true });
  resize();

  let darkBlend = document.documentElement.dataset.theme === 'dark' ? 1 : 0;

  const frame = (now: number) => {
    if (!active) return;
    curMX += (targetMX - curMX) * 0.05;
    curMY += (targetMY - curMY) * 0.05;

    const wantDark = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
    darkBlend += (wantDark - darkBlend) * 0.1;

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, now * 0.001);
    gl.uniform2f(uMouse, curMX, curMY);
    gl.uniform1f(uDark, darkBlend);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    rafId = requestAnimationFrame(frame);
  };

  return {
    setActive(on: boolean) {
      active = on;
      canvas.classList.toggle('is-active', on);
      if (on) {
        resize();
        if (!rafId) rafId = requestAnimationFrame(frame);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
  };
}
