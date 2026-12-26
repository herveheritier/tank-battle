export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function normAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}
export function angleDiff(target, current) {
  return normAngle(target - current);
}
export function dampAngle(cur, target, lambda, dt) {
  return cur + angleDiff(target, cur) * (1 - Math.exp(-lambda * dt));
}
export function turnToward(cur, target, maxStep) {
  const d = angleDiff(target, cur);
  return cur + clamp(d, -maxStep, maxStep);
}

export const Mat4 = {
  identity(out = new Float32Array(16)) {
    out.fill(0); out[0] = out[5] = out[10] = out[15] = 1; return out;
  },
  multiply(a, b, out = new Float32Array(16)) {
    const r = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let row = 0; row < 4; row++) {
        r[c * 4 + row] =
          a[row] * b[c * 4] + a[4 + row] * b[c * 4 + 1] +
          a[8 + row] * b[c * 4 + 2] + a[12 + row] * b[c * 4 + 3];
      }
    }
    out.set(r); return out;
  },
  perspective(fovy, aspect, near, far, out = new Float32Array(16)) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out.fill(0);
    out[0] = f / aspect; out[5] = f; out[10] = (far + near) * nf;
    out[11] = -1; out[14] = 2 * far * near * nf; return out;
  },
  lookAt(eye, target, up, out = new Float32Array(16)) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1; return out;
  },
  invert(a, out = new Float32Array(16)) {
    const r = new Float32Array(16);
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) { return Mat4.identity(out); }
    det = 1 / det;
    r[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    r[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    r[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    r[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    r[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    r[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    r[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    r[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    r[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    r[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    r[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    r[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    r[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    r[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    r[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    r[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    out.set(r); return out;
  },
  compose(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, out = new Float32Array(16)) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    out[0] = c * sx; out[1] = 0; out[2] = -s * sx; out[3] = 0;
    out[4] = 0; out[5] = sy; out[6] = 0; out[7] = 0;
    out[8] = s * sz; out[9] = 0; out[10] = c * sz; out[11] = 0;
    out[12] = x; out[13] = y; out[14] = z; out[15] = 1; return out;
  },
  // Oriente un modèle sur un plan de pente : l'avant est le cap projeté sur le plan,
  // le haut suit la normale, la droite complète le repère.
  orient(out, x, y, z, normal, yaw = 0, sx = 1, sy = sx, sz = sx) {
    const nx = normal ? normal[0] : 0, ny = normal ? normal[1] : 1, nz = normal ? normal[2] : 0;
    let fx = Math.sin(yaw), fz = Math.cos(yaw);
    const d = fx * nx + fz * nz;
    fx -= nx * d; fz -= nz * d;
    let fy = -(nx * fx + nz * fz) / (ny || 1);
    let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    const rx = ny * fz - nz * fy, ry = nz * fx - nx * fz, rz = nx * fy - ny * fx;
    out[0] = rx * sx; out[1] = ry * sx; out[2] = rz * sx; out[3] = 0;
    out[4] = nx * sy; out[5] = ny * sy; out[6] = nz * sy; out[7] = 0;
    out[8] = fx * sz; out[9] = fy * sz; out[10] = fz * sz; out[11] = 0;
    out[12] = x; out[13] = y; out[14] = z; out[15] = 1; return out;
  }
};

export function transform4(m, x, y, z, w = 1, out = [0, 0, 0, 0]) {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
  out[3] = m[3] * x + m[7] * y + m[11] * z + m[15] * w;
  return out;
}

// Segment / AABB. Returns entry parameter in [0,1] or -1.
export function segmentAABB(p0, p1, c) {
  let tmin = 0, tmax = 1;
  const axes = [
    [p0[0], p1[0], c.x - c.hx - 0.15, c.x + c.hx + 0.15],
    [p0[1], p1[1], c.y0 || 0, (c.y0 || 0) + c.h],
    [p0[2], p1[2], c.z - c.hz - 0.15, c.z + c.hz + 0.15]
  ];
  for (const [a, b, lo, hi] of axes) {
    const d = b - a;
    if (Math.abs(d) < 1e-8) { if (a < lo || a > hi) return -1; }
    else {
      let t1 = (lo - a) / d, t2 = (hi - a) / d;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}

// 2D segment / circle (XZ). Parameter in [0,1] or -1.
export function segmentCircle(p0, p1, cx, cz, r) {
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2];
  const fx = p0[0] - cx, fz = p0[2] - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-9) return (fx * fx + fz * fz <= r * r) ? 0 : -1;
  const b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  const t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return -1;
}

export function pointInAABB(x, z, c, margin = 0) {
  return x > c.x - c.hx - margin && x < c.x + c.hx + margin && z > c.z - c.hz - margin && z < c.z + c.hz + margin;
}
