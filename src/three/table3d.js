import * as THREE from 'three';

const CARD_W = 6.1;
const CARD_H = 8.85;

const MONTH_COLOR = {
  1: '#d8443c', 2: '#e06a8f', 3: '#ef8fb2', 4: '#8a63c9', 5: '#9a6bd4',
  6: '#cf3b52', 7: '#d84a63', 8: '#e3b93f', 9: '#d9a92e', 10: '#d2432f',
};
const MONTHS = ['', '송학', '매화', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국화', '단풍'];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFlower(ctx, n, cx, cy, scale) {
  const col = MONTH_COLOR[n];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(120,60,30,0.35)';
  ctx.lineWidth = 1.2;
  const petals = n === 8 ? 0 : n % 2 === 0 ? 6 : 5;
  if (n === 8) {
    // 공산 — 산봉우리
    ctx.beginPath();
    ctx.moveTo(-46 * scale, 26 * scale);
    ctx.lineTo(-8 * scale, -30 * scale);
    ctx.lineTo(12 * scale, -4 * scale);
    ctx.lineTo(28 * scale, -22 * scale);
    ctx.lineTo(50 * scale, 26 * scale);
    ctx.closePath();
    ctx.fill();
  } else if (n === 10) {
    // 단풍잎
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 22 * scale, Math.sin(a) * 22 * scale, 13 * scale, 24 * scale, a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 21 * scale, Math.sin(a) * 21 * scale, 12 * scale, 19 * scale, a + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.fillStyle = '#f3d36a';
    ctx.arc(0, 0, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // 줄기
  ctx.strokeStyle = 'rgba(60,110,60,0.6)';
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  ctx.moveTo(0, petals ? 26 * scale : 26 * scale);
  ctx.quadraticCurveTo(14 * scale, 52 * scale, -2 * scale, 72 * scale);
  ctx.stroke();
  ctx.restore();
}

function cardFaceTexture(n, s) {
  const W = 320, H = 464;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fdf8ec');
  g.addColorStop(0.55, '#f4ead4');
  g.addColorStop(1, '#e4d5b4');
  ctx.fillStyle = g;
  roundRect(ctx, 6, 6, W - 12, H - 12, 18);
  ctx.fill();

  // 테두리 — 다크 럭셔리 금장
  ctx.strokeStyle = 'rgba(150,40,40,0.5)';
  ctx.lineWidth = 3;
  roundRect(ctx, 14, 14, W - 28, H - 28, 14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,150,60,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, 22, 22, W - 44, H - 44, 10);
  ctx.stroke();

  // 은은한 화투 꽃 무늬 배경
  ctx.save();
  ctx.globalAlpha = 0.16;
  drawFlower(ctx, n, W * 0.5, H * 0.55, 2.0);
  ctx.restore();

  // 모서리 숫자
  ctx.fillStyle = MONTH_COLOR[n];
  ctx.font = '900 62px "Noto Serif KR", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(n), 32, 28);
  ctx.save();
  ctx.translate(W - 32, H - 28);
  ctx.rotate(Math.PI);
  ctx.fillText(String(n), 0, 0);
  ctx.restore();

  // 한가운데 큰 숫자 — 한눈에 들어오게
  const size = n === 10 ? 176 : 212;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(120,70,20,0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const numGrad = ctx.createLinearGradient(W * 0.5, H * 0.28, W * 0.5, H * 0.78);
  numGrad.addColorStop(0, '#3a2210');
  numGrad.addColorStop(0.55, '#1d1207');
  numGrad.addColorStop(1, '#5a3a16');
  ctx.fillStyle = numGrad;
  ctx.font = `900 ${size}px "Noto Serif KR", Georgia, serif`;
  ctx.fillText(String(n), W * 0.5, H * 0.52);
  ctx.restore();

  // 아래쪽 작은 표식 (같은 숫자 사본 구분)
  ctx.fillStyle = 'rgba(120,90,60,0.55)';
  ctx.beginPath();
  ctx.arc(W * 0.5 - 14, H - 44, s === 0 ? 5 : 4, 0, Math.PI * 2);
  ctx.fill();
  if (s === 1) {
    ctx.beginPath();
    ctx.arc(W * 0.5 + 14, H - 44, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(140,105,60,0.5)';
  ctx.font = '700 18px "Noto Serif KR", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('타짜', W * 0.5, H - 22);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cardBackTexture(skin) {
  const W = 320, H = 464;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const gold = skin === 'gold';
  const base = gold ? '#140f08' : '#2a0d14';
  const accent = gold ? '#e8c15c' : '#c9a14a';
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, base);
  g.addColorStop(0.5, gold ? '#221a0e' : '#3a1220');
  g.addColorStop(1, base);
  ctx.fillStyle = g;
  roundRect(ctx, 4, 4, W - 8, H - 8, 16);
  ctx.fill();

  // 격자 패턴
  ctx.strokeStyle = gold ? 'rgba(200,160,70,0.20)' : 'rgba(200,150,80,0.16)';
  ctx.lineWidth = 1;
  for (let i = -H; i < W; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + H, 0);
    ctx.lineTo(i, H);
    ctx.stroke();
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  roundRect(ctx, 16, 16, W - 32, H - 32, 12);
  ctx.stroke();
  ctx.lineWidth = 1;
  roundRect(ctx, 26, 26, W - 52, H - 52, 8);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = gold ? '#1b1408' : '#2a0d14';
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = 'bold 46px "Noto Serif KR", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('타짜', W / 2, H / 2 + 2);

  // 모서리 장식
  [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]].forEach(([x, y]) => {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function feltTexture(skin) {
  const S = 1024;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const pal = {
    green: ['#0e3524', '#175a3a', '#0b2a1d'],
    royal: ['#3a0c18', '#681626', '#2a0710'],
    black: ['#101014', '#232329', '#0a0a0d'],
  }[skin] || ['#0e3524', '#175a3a', '#0b2a1d'];
  ctx.fillStyle = pal[0];
  ctx.fillRect(0, 0, S, S);
  // 노이즈
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  const rg = ctx.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.52);
  rg.addColorStop(0, pal[1]);
  rg.addColorStop(1, pal[2]);
  ctx.fillStyle = rg;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(0, 0, S, S);
  ctx.globalAlpha = 1;
  // 중앙 금선 링
  ctx.strokeStyle = 'rgba(212,175,90,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.325, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function chipSideTexture() {
  const W = 512, H = 64;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#1b1b1b';
    ctx.fillRect((i * W) / 24, 0, W / 24, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Table3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.onPeek = opts.onPeek || (() => {});
    this.conf = { tableSkin: 'green', cardSkin: 'classic' };
    this.cards = new Map();
    this.seatGroups = new Map();
    this.potChips = [];
    this.betChips = new Map();
    this.pointer = { active: false, seat: null, startY: 0, dirY: 0, peekTarget: 0, locked: false };
    this.time = 0;
    this.shakeAmt = 0;
    this.flashAmt = 0;
    this.flashColor = new THREE.Color('#ff2d2d');
    this.running = false;

    this.init();
  }

  init() {
    const canvas = this.canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#050607');
    this.scene.fog = new THREE.FogExp2('#050607', 0.012);

    this.camera = new THREE.PerspectiveCamera(54, 0.46, 0.1, 300);
    this.camera.position.set(0, 41, 14.5);
    this.camera.lookAt(0, 0, -4);

    this.buildTable();
    this.buildLights();
    this.buildAtmosphere();
    this.buildDeck();

    this.resize();
    this.running = true;
    this.clock = new THREE.Clock();
    this.animate();
  }

  buildTable() {
    const group = new THREE.Group();
    this.tableGroup = group;
    this.scene.add(group);

    this.feltTex = feltTexture(this.conf.tableSkin);
    const feltMat = new THREE.MeshStandardMaterial({ map: this.feltTex, roughness: 0.96, metalness: 0.05 });
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(15.4, 15.4, 1.1, 72), feltMat);
    felt.position.y = -0.55;
    felt.receiveShadow = true;
    group.add(felt);

    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3a2114, roughness: 0.55, metalness: 0.35 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(15.6, 0.85, 14, 96), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    group.add(rim);

    const edge = new THREE.Mesh(new THREE.CylinderGeometry(15.9, 15.9, 1.9, 72), rimMat);
    edge.position.y = -1.0;
    group.add(edge);

    // 중앙 라인
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8b25a, transparent: true, opacity: 0.18 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 6.75, 64), lineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);
  }

  buildLights() {
    const amb = new THREE.AmbientLight(0x8899aa, 0.5);
    this.scene.add(amb);

    const key = new THREE.SpotLight(0xffe0b0, 900, 70, Math.PI / 4.2, 0.55, 1.6);
    key.position.set(0, 30, 6);
    key.target.position.set(0, 0, 0);
    this.scene.add(key, key.target);
    this.keyLight = key;

    const warm = new THREE.PointLight(0xff9a4a, 120, 40, 1.8);
    warm.position.set(-9, 7, -13);
    this.scene.add(warm);
    this.candleA = warm;

    const cool = new THREE.PointLight(0x5a86ff, 70, 40, 1.8);
    cool.position.set(10, 6, -11);
    this.scene.add(cool);
    this.candleB = cool;

    const front = new THREE.PointLight(0x66aaff, 40, 30, 2);
    front.position.set(0, 6, 16);
    this.scene.add(front);
  }

  buildAtmosphere() {
    const count = 260;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = Math.random() * 16;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.09, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  }

  buildDeck() {
    const back = cardBackTexture(this.conf.cardSkin);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1e7d2, roughness: 0.75 });
    const backMat = new THREE.MeshStandardMaterial({ map: back, roughness: 0.6, metalness: 0.15 });
    this.deck = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.BoxGeometry(CARD_W * 0.82, 0.09, CARD_H * 0.82);
      const m = new THREE.Mesh(geo, [bodyMat, bodyMat, backMat, bodyMat, bodyMat, bodyMat]);
      m.position.set(0, i * 0.1, 0);
      m.rotation.y = 0.06 * i;
      this.deck.add(m);
    }
    this.deck.position.set(-9.6, 0.1, 2.2);
    this.deck.scale.setScalar(0.62);
    this.deck.rotation.y = 0.4;
    this.scene.add(this.deck);
  }

  setConfig(conf) {
    const tableChanged = conf.tableSkin && conf.tableSkin !== this.conf.tableSkin;
    const cardChanged = conf.cardSkin && conf.cardSkin !== this.conf.cardSkin;
    this.conf = { ...this.conf, ...conf };
    if (tableChanged) {
      const old = this.feltTex;
      this.feltTex = feltTexture(this.conf.tableSkin);
      this.tableGroup.children[0].material.map = this.feltTex;
      this.tableGroup.children[0].material.needsUpdate = true;
      if (old) old.dispose();
    }
    if (cardChanged) {
      const back = cardBackTexture(this.conf.cardSkin);
      this.deck.children.forEach((m) => {
        if (m.material[2]) {
          if (m.material[2].map) m.material[2].map.dispose();
          m.material[2].map = back;
          m.material[2].needsUpdate = true;
        }
      });
      this.cards.forEach((entry) => {
        if (entry.backMat) {
          if (entry.backMat.map) entry.backMat.map.dispose();
          entry.backMat.map = back;
          entry.backMat.needsUpdate = true;
        }
      });
    }
  }

  makeCardMesh(card) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4ead6, roughness: 0.72 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.8 });
    const geo = new THREE.BoxGeometry(CARD_W, 0.07, CARD_H);
    const backMat = new THREE.MeshStandardMaterial({ map: cardBackTexture(this.conf.cardSkin), roughness: 0.62, metalness: 0.12 });
    const mesh = new THREE.Mesh(geo, [edgeMat, edgeMat, bodyMat, bodyMat, edgeMat, edgeMat]);
    mesh.position.y = 0;
    group.add(mesh);

    // 면(앞면) — group 로컬 +Y
    const faceMat = new THREE.MeshStandardMaterial({ map: cardFaceTexture(card.n || 1, card.s || 0), roughness: 0.62 });
    faceMat.transparent = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 0.98, CARD_H * 0.98), faceMat);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.041;
    group.add(face);

    // 뒷면 — group 로컬 -Y
    const back = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 0.98, CARD_H * 0.98), backMat);
    back.rotation.x = Math.PI / 2;
    back.position.y = -0.041;
    group.add(back);

    group.userData = { faceMat, backMat, face };
    return group;
  }

  ensureCard(card, seatIndex, cardIndex) {
    let entry = this.cards.get(card.id);
    if (!entry) {
      const mesh = this.makeCardMesh(card);
      mesh.position.copy(this.deck.position);
      mesh.scale.setScalar(0.4);
      this.scene.add(mesh);
      entry = { mesh, seatIndex, cardIndex, target: null, state: 'spawn', faceN: card.n ?? null };
      this.cards.set(card.id, entry);
    }
    return entry;
  }

  refreshFace(entry, card) {
    const faceMat = entry.mesh.userData.faceMat;
    if (!faceMat) return;
    if (faceMat.map) faceMat.map.dispose();
    faceMat.map = cardFaceTexture(card.n || 1, card.s || 0);
    faceMat.needsUpdate = true;
    entry.faceN = card.n ?? null;
  }

  seatLayout(count) {
    const layouts = {
      2: [{ x: 0, z: 6.0, rot: 0, scale: 0.66 }, { x: 0, z: -6.2, rot: Math.PI, scale: 0.56 }],
      3: [
        { x: 0, z: 6.0, rot: 0, scale: 0.66 },
        { x: -5.6, z: -3.0, rot: Math.PI * 0.82, scale: 0.54 },
        { x: 5.6, z: -3.0, rot: -Math.PI * 0.82, scale: 0.54 },
      ],
      4: [
        { x: 0, z: 6.0, rot: 0, scale: 0.66 },
        { x: -6.0, z: -2.4, rot: Math.PI * 0.78, scale: 0.52 },
        { x: 0, z: -6.9, rot: Math.PI, scale: 0.52 },
        { x: 6.0, z: -2.4, rot: -Math.PI * 0.78, scale: 0.52 },
      ],
      5: [
        { x: 0, z: 6.0, rot: 0, scale: 0.66 },
        { x: -7.8, z: -1.6, rot: Math.PI * 0.72, scale: 0.46 },
        { x: -3.4, z: -6.4, rot: Math.PI * 0.94, scale: 0.46 },
        { x: 3.4, z: -6.4, rot: -Math.PI * 0.94, scale: 0.46 },
        { x: 7.8, z: -1.6, rot: -Math.PI * 0.72, scale: 0.46 },
      ],
      6: [
        { x: 0, z: 6.0, rot: 0, scale: 0.66 },
        { x: -8.4, z: -0.6, rot: Math.PI * 0.68, scale: 0.42 },
        { x: -5.0, z: -5.0, rot: Math.PI * 0.86, scale: 0.42 },
        { x: 0, z: -6.8, rot: Math.PI, scale: 0.42 },
        { x: 5.0, z: -5.0, rot: -Math.PI * 0.86, scale: 0.42 },
        { x: 8.4, z: -0.6, rot: -Math.PI * 0.68, scale: 0.42 },
      ],
    };
    return layouts[Math.max(2, Math.min(6, count))] || layouts[4];
  }

  cardTarget(layout, seatIndex, cardIndex, isMe, count = 2) {
    const isOpen = cardIndex === 0;
    const spread = isMe ? 4.9 : 7.4 * layout.scale;
    const x = count === 1 ? layout.x : layout.x + (cardIndex === 0 ? -spread / 2 : spread / 2);
    const z = layout.z - (isMe ? 1.7 : 0);
    const scale = layout.scale * (isMe ? 0.9 : (count === 1 ? 1.15 : 1));
    return {
      x,
      y: isOpen ? 0.16 : 0.1,
      z,
      rotY: 0,
      scale,
      tilt: isMe ? 0.32 : 0.08,
      isMe,
      isOpen,
    };
  }

  chipMesh(color) {
    const sideTex = this.chipSideTex || (this.chipSideTex = chipSideTexture());
    const top = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.28 });
    const side = new THREE.MeshStandardMaterial({ color, map: sideTex, roughness: 0.5, metalness: 0.2 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.28, 32), [side, top, top]);
    return m;
  }

  chipColor(value) {
    if (value >= 5000) return 0xe8c15c;
    if (value >= 500) return 0x232329;
    if (value >= 100) return 0x2f62c8;
    return 0xc23b3b;
  }

  update(view) {
    this.view = view;
    if (view.tableSkin) this.setConfig({ tableSkin: view.tableSkin, cardSkin: view.cardSkin });

    const seats = view.seats || [];
    const layout = this.seatLayout(seats.length);
    const seen = new Set();

    seats.forEach((s, i) => {
      const base = layout[i];
      s.cards.forEach((card, ci) => {
        if (!card || !card.id) return;
        seen.add(card.id);
        const entry = this.ensureCard(card, s.seat, ci);
        if ((card.n ?? null) !== entry.faceN) this.refreshFace(entry, card);
        const target = this.cardTarget(base, s.seat, ci, s.isMe, s.cards.length);
        const isHidden = !card.known && !card.revealed;
        let rotX = target.tilt;
        if (isHidden) rotX = Math.PI - 0.05;
        if (s.folded) {
          target.y = 0.02;
          target.x += (ci === 0 ? -1.1 : 1.1);
          rotX = isHidden ? Math.PI : 0;
        }
        entry.target = {
          x: target.x,
          y: target.y,
          z: target.z,
          rotX,
          rotY: target.rotY,
          scale: target.scale,
        };
        entry.seat = s.seat;
        entry.isMe = s.isMe;
        entry.hidden = isHidden;
        entry.cardIndex = ci;
      });
    });

    // 없어진 카드 정리
    for (const [id, entry] of this.cards.entries()) {
      if (!seen.has(id)) {
        if (entry.target) entry.target.scale = 0.001;
        entry.gone = (entry.gone || 0) + 1;
        if (entry.gone > 40) {
          this.scene.remove(entry.mesh);
          entry.mesh.traverse((o) => {
            if (o.material) {
              const arr = Array.isArray(o.material) ? o.material : [o.material];
              arr.forEach((m) => {
                if (m.map) m.map.dispose();
                m.dispose();
              });
            }
          });
          this.cards.delete(id);
        }
      }
    }

    this.updatePot(view.pot || 0);
    this.updateBets(seats, layout);
    this.deck.visible = !view.hideDeck;
  }

  updatePot(pot) {
    const chipValue = 100;
    let count = Math.min(16, Math.max(0, Math.round(pot / chipValue)));
    if (pot > 0 && count === 0) count = 1;
    while (this.potChips.length < count) {
      const colors = [0xc23b3b, 0x2f62c8, 0x232329, 0xe8c15c];
      const m = this.chipMesh(colors[this.potChips.length % 4]);
      const i = this.potChips.length;
      m.position.set((i % 3 - 1) * 0.95, 0.15 + Math.floor(i / 3) * 0.29, (i % 2 - 0.5) * 0.8 - 0.6);
      m.scale.setScalar(0.001);
      this.scene.add(m);
      this.potChips.push(m);
    }
    while (this.potChips.length > count) {
      const m = this.potChips.pop();
      this.scene.remove(m);
    }
    this.potTarget = count;
  }

  updateBets(seats, layout) {
    seats.forEach((s, i) => {
      const key = s.seat;
      let group = this.betChips.get(key);
      const n = Math.min(4, Math.max(0, Math.round((s.bet || 0) / 50)));
      if (!group) {
        group = new THREE.Group();
        this.scene.add(group);
        this.betChips.set(key, group);
      }
      while (group.children.length < n) {
        const m = this.chipMesh(this.chipColor(s.bet));
        m.position.set(0, group.children.length * 0.24 + 0.14, 0);
        m.scale.setScalar(0.32);
        group.add(m);
      }
      while (group.children.length > n) group.remove(group.children[group.children.length - 1]);
      const base = layout[i];
      const front = s.isMe ? -2.6 : 2.2;
      group.position.set(base.x * 0.82 + Math.cos(base.rot) * front * 0.0, 0, base.z + (s.isMe ? -3.2 : 2.4));
      group.visible = n > 0 && !s.folded;
    });
  }

  resize() {
    const el = this.canvas.parentElement;
    const w = el.clientWidth;
    const h = el.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.width = w;
    this.height = h;
  }

  shake(power = 1) {
    this.shakeAmt = Math.min(1.6, this.shakeAmt + power);
  }

  flash(color = '#ff2d2d', amt = 1) {
    this.flashColor = new THREE.Color(color);
    this.flashAmt = Math.min(1.2, this.flashAmt + amt);
  }

  animate() {
    if (!this.running) return;
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    // 카드 이동
    for (const entry of this.cards.values()) {
      if (!entry.target) continue;
      const m = entry.mesh;
      const t = entry.target;
      const k = 1 - Math.pow(0.001, dt);
      m.position.x += (t.x - m.position.x) * k;
      m.position.y += (t.y - m.position.y) * k;
      m.position.z += (t.z - m.position.z) * k;
      const rotX = entry.hidden ? this.peekRotation(entry, t.rotX) : t.rotX;
      m.rotation.x += (rotX - m.rotation.x) * (entry.hidden && this.pointer.active && this.pointer.seat === entry.seat ? 0.6 : k);
      m.rotation.y += (t.rotY - m.rotation.y) * k;
      const sc = m.scale.x + (t.scale - m.scale.x) * k;
      m.scale.setScalar(sc);
    }

    // 팟 칩 등장
    this.potChips.forEach((m, i) => {
      const s = m.scale.x + (0.9 - m.scale.x) * Math.min(1, dt * 9);
      m.scale.setScalar(s);
      m.rotation.y += dt * 0.2;
    });

    // 촛불 흔들림
    if (this.candleA) {
      this.candleA.intensity = 110 + Math.sin(this.time * 4.1) * 14 + Math.sin(this.time * 9.3) * 6;
    }
    if (this.candleB) {
      this.candleB.intensity = 62 + Math.sin(this.time * 3.2 + 1.4) * 10;
    }
    if (this.dust) {
      this.dust.rotation.y += dt * 0.02;
      this.dust.position.y = Math.sin(this.time * 0.25) * 0.4;
    }

    // 카메라 흔들림
    this.shakeAmt *= Math.pow(0.02, dt);
    this.flashAmt *= Math.pow(0.02, dt);
    const sx = (Math.random() - 0.5) * this.shakeAmt * 1.4;
    const sy = (Math.random() - 0.5) * this.shakeAmt * 1.1;
    this.camera.position.set(0 + sx, 29 + sy, 26.5);
    this.camera.lookAt(0, 0, -2);
    this.renderer.toneMappingExposure = 1.15 + this.flashAmt * 0.35;

    this.renderer.render(this.scene, this.camera);
  }

  peekRotation(entry, baseRot) {
    const flat = Math.PI - 0.05;
    if (!this.pointer.active || this.pointer.seat !== entry.seat) {
      return entry.peekLock ? 0.32 : flat;
    }
    return flat * (1 - 0.94 * this.pointer.peekTarget);
  }

  revealMine() {
    let hit = false;
    this.cards.forEach((e) => {
      if (e.isMe && e.hidden) {
        e.peekLock = true;
        hit = true;
      }
    });
    if (hit) this.onPeek('peek');
  }

  setPeekEnabled(on) {
    this.peekEnabled = on;
  }

  attachPointer(mySeat) {
    const el = this.canvas;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const pick = (clientX, clientY) => {
      const rect = el.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ndc, this.camera);
      const meshes = [];
      this.cards.forEach((e) => {
        if (e.isMe) meshes.push(e.mesh);
      });
      const hits = ray.intersectObjects(meshes, true);
      if (!hits.length) return null;
      let obj = hits[0].object;
      while (obj.parent && !obj.userData?.faceMat) obj = obj.parent;
      for (const [id, e] of this.cards.entries()) if (e.mesh === obj) return e;
      return null;
    };

    const down = (ev) => {
      if (this.peekEnabled === false) return;
      const e = pick(ev.clientX, ev.clientY);
      if (!e || !e.hidden) return;
      this.pointer.active = true;
      this.pointer.entry = e;
      this.pointer.seat = e.seat;
      this.pointer.startY = ev.clientY;
      this.pointer.moved = 0;
      this.pointer.peekTarget = 0;
      this.onPeek('start');
    };
    const move = (ev) => {
      if (!this.pointer.active || !this.pointer.entry) return;
      const dy = this.pointer.startY - ev.clientY;
      this.pointer.moved = Math.max(this.pointer.moved, Math.abs(dy));
      this.pointer.peekTarget = Math.max(0, Math.min(1, dy / 130));
      if (this.pointer.peekTarget > 0.35 && !this.pointer.sounded) {
        this.pointer.sounded = true;
        this.onPeek('peek');
      }
    };
    const up = () => {
      if (!this.pointer.active) return;
      const e = this.pointer.entry;
      if (e && this.pointer.moved < 12) {
        e.peekLock = !e.peekLock;
        this.onPeek(e.peekLock ? 'peek' : 'hide');
      } else if (e) {
        e.peekLock = false;
        this.onPeek('hide');
      }
      this.pointer.active = false;
      this.pointer.entry = null;
      this.pointer.seat = null;
      this.pointer.peekTarget = 0;
      this.pointer.sounded = false;
    };

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this._detach = () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }

  dispose() {
    this.running = false;
    if (this._detach) this._detach();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const arr = Array.isArray(o.material) ? o.material : [o.material];
        arr.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
  }
}
