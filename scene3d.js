import * as THREE from './vendor/three.module.js';

let sharedRenderer = null;
let sharedEnvMap = null;
let sharedImmortalEnvMap = null;
let cachedTextures = null;
let activeController = null;

function getRenderer() {
  if (sharedRenderer) return sharedRenderer;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sharedRenderer = renderer;

  // Génère une carte d'environnement studio dramatique pour des reflets réalistes (bois verni, acier, or 24k, cristal)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090b10);

  const addPanel = (color, intensity, pos, scale, look = [0, 0, 0]) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(scale[0], scale[1]), mat);
    mesh.position.set(...pos);
    mesh.lookAt(...look);
    envScene.add(mesh);
  };

  addPanel(0xfff0d4, 4.2, [6, 8, 6], [7, 7]);
  addPanel(0x9ec6ff, 2.8, [-7, 5, -4], [8, 6]);
  addPanel(0xf5b95f, 3.4, [0, 10, -6], [10, 4]);
  addPanel(0x6485a8, 1.8, [-5, -3, 6], [6, 4]);
  addPanel(0xffe2a8, 1.8, [5, 1, -7], [5, 8]);

  sharedEnvMap = pmrem.fromScene(envScene, 0.04).texture;

  // Environnement obscur à contre-jour rouge sang dédié au Roi Immortel (noir profond + silhouette écarlate)
  const darkEnv = new THREE.Scene();
  darkEnv.background = new THREE.Color(0x030102);
  const addDarkPanel = (color, intensity, pos, scale, look = [0, 0, 0]) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(scale[0], scale[1]), mat);
    mesh.position.set(...pos);
    mesh.lookAt(...look);
    darkEnv.add(mesh);
  };
  addDarkPanel(0xc81422, 3.2, [-6, 4, -5], [8, 8]);
  addDarkPanel(0xb50e1a, 3.0, [6, 4, -5], [8, 8]);
  addDarkPanel(0x8f0a13, 2.4, [0, 8, -6], [10, 5]);
  addDarkPanel(0x3a181c, 0.65, [3, 5, 7], [6, 6]);
  sharedImmortalEnvMap = pmrem.fromScene(darkEnv, 0.045).texture;

  pmrem.dispose();
  return renderer;
}

function stopActiveScene() {
  if (activeController) {
    activeController.dispose();
    activeController = null;
  }
}

function getTextures() {
  if (cachedTextures) return cachedTextures;

  // 1. Texture Bois Noble (Noyer / Acajou sculpté + veinage + bump)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wctx = woodCanvas.getContext('2d');
  const wGrad = wctx.createLinearGradient(0, 0, 0, 512);
  wGrad.addColorStop(0, '#6e4326');
  wGrad.addColorStop(0.5, '#855230');
  wGrad.addColorStop(1, '#58341c');
  wctx.fillStyle = wGrad;
  wctx.fillRect(0, 0, 512, 512);

  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 512;
  woodBumpCanvas.height = 512;
  const wbctx = woodBumpCanvas.getContext('2d');
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 240; i++) {
    const x = (i / 240) * 512;
    const dark = i % 3 === 0;
    wctx.strokeStyle = dark ? 'rgba(42, 20, 9, 0.34)' : 'rgba(178, 118, 72, 0.18)';
    wctx.lineWidth = 1 + (i % 4) * 0.8;
    wbctx.strokeStyle = dark ? 'rgba(90,90,90,0.45)' : 'rgba(175,175,175,0.35)';
    wbctx.lineWidth = wctx.lineWidth;
    wctx.beginPath();
    wbctx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const wave = Math.sin(y * 0.022 + i * 0.37) * 7 + Math.cos(y * 0.06 - i * 0.15) * 3;
      if (y === 0) {
        wctx.moveTo(x + wave, y);
        wbctx.moveTo(x + wave, y);
      } else {
        wctx.lineTo(x + wave, y);
        wbctx.lineTo(x + wave, y);
      }
    }
    wctx.stroke();
    wbctx.stroke();
  }
  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  const woodBump = new THREE.CanvasTexture(woodBumpCanvas);
  woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

  // 2. Texture Métal brossé / Damas forgé
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 512;
  metalCanvas.height = 512;
  const mctx = metalCanvas.getContext('2d');
  mctx.fillStyle = '#adb9c7';
  mctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const v = 155 + Math.floor(Math.sin(y * 0.19) * 18 + ((y * 37) % 23));
    mctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
    mctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 65; i++) {
    mctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(45,58,74,0.16)';
    mctx.lineWidth = 1.5;
    mctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = ((i * 8 + Math.sin(x * 0.03 + i) * 14) + 512) % 512;
      x === 0 ? mctx.moveTo(x, yy) : mctx.lineTo(x, yy);
    }
    mctx.stroke();
  }
  const metalMap = new THREE.CanvasTexture(metalCanvas);
  metalMap.colorSpace = THREE.SRGBColorSpace;
  metalMap.wrapS = metalMap.wrapT = THREE.RepeatWrapping;
  const metalBump = new THREE.CanvasTexture(metalCanvas);
  metalBump.wrapS = metalBump.wrapT = THREE.RepeatWrapping;

  // 3. Texture Roi Immortel (Fissures braise sang très subtiles sur obsidienne noire profonde)
  const immCanvas = document.createElement('canvas');
  immCanvas.width = 512;
  immCanvas.height = 512;
  const ictx = immCanvas.getContext('2d');
  ictx.fillStyle = '#020203';
  ictx.fillRect(0, 0, 512, 512);
  const drawVein = (x0, y0, angle, depth, color, width) => {
    if (depth <= 0) return;
    ictx.save();
    ictx.strokeStyle = color;
    ictx.shadowColor = '#7a0912';
    ictx.shadowBlur = 8;
    ictx.lineWidth = width;
    ictx.beginPath();
    ictx.moveTo(x0, y0);
    let x = x0, y = y0, a = angle;
    for (let s = 0; s < 9; s++) {
      a += (Math.sin(s * 2.3 + depth + x0 * 0.02) - 0.48) * 0.5;
      x += Math.cos(a) * 18;
      y += Math.sin(a) * 18;
      ictx.lineTo(x, y);
      if (s === 4 && depth > 1) {
        drawVein(x, y, a + 0.65, depth - 1, color, width * 0.6);
      }
    }
    ictx.stroke();
    ictx.restore();
  };
  for (let i = 0; i < 10; i++) {
    drawVein((i * 89) % 512, (i * 137) % 512, i * 1.1, 2, 'rgba(138, 14, 24, 0.65)', 1.6);
  }
  const immortalEmissive = new THREE.CanvasTexture(immCanvas);
  immortalEmissive.colorSpace = THREE.SRGBColorSpace;
  immortalEmissive.wrapS = immortalEmissive.wrapT = THREE.RepeatWrapping;

  // 4. Sprite particule douce lumineuse
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const sctx = sparkCanvas.getContext('2d');
  const sgrad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  sgrad.addColorStop(0, 'rgba(255,255,255,1)');
  sgrad.addColorStop(0.28, 'rgba(255,244,214,0.85)');
  sgrad.addColorStop(0.65, 'rgba(255,205,120,0.22)');
  sgrad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 64, 64);
  const sparkMap = new THREE.CanvasTexture(sparkCanvas);

  // 5. Anneau runique / sceau au sol
  const sealCanvas = document.createElement('canvas');
  sealCanvas.width = 512;
  sealCanvas.height = 512;
  const rctx = sealCanvas.getContext('2d');
  rctx.strokeStyle = '#ffffff';
  rctx.fillStyle = '#ffffff';
  rctx.translate(256, 256);
  for (const rad of [232, 214, 168, 160]) {
    rctx.lineWidth = rad === 214 ? 3 : 1.5;
    rctx.globalAlpha = rad === 214 ? 0.9 : 0.45;
    rctx.beginPath();
    rctx.arc(0, 0, rad, 0, Math.PI * 2);
    rctx.stroke();
  }
  rctx.globalAlpha = 0.85;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    rctx.save();
    rctx.rotate(a);
    rctx.fillRect(-2, -230, 4, i % 3 === 0 ? 16 : 8);
    if (i % 2 === 0) {
      rctx.beginPath();
      rctx.moveTo(0, -196);
      rctx.lineTo(6, -184);
      rctx.lineTo(0, -174);
      rctx.lineTo(-6, -184);
      rctx.closePath();
      rctx.stroke();
    }
    rctx.restore();
  }
  const sealMap = new THREE.CanvasTexture(sealCanvas);

  // 6. Halo d'éclipse rouge sombre (fondu radial doux sans bord visible)
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 512;
  haloCanvas.height = 512;
  const hctx = haloCanvas.getContext('2d');
  const hgrad = hctx.createRadialGradient(256, 256, 0, 256, 256, 250);
  hgrad.addColorStop(0, 'rgba(185, 16, 28, 0.92)');
  hgrad.addColorStop(0.28, 'rgba(138, 10, 20, 0.68)');
  hgrad.addColorStop(0.58, 'rgba(72, 4, 10, 0.28)');
  hgrad.addColorStop(0.85, 'rgba(24, 1, 4, 0.06)');
  hgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  hctx.fillStyle = hgrad;
  hctx.fillRect(0, 0, 512, 512);
  const crimsonHaloMap = new THREE.CanvasTexture(haloCanvas);
  crimsonHaloMap.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = { woodMap, woodBump, metalMap, metalBump, immortalEmissive, sparkMap, sealMap, crimsonHaloMap };
  return cachedTextures;
}

export function createPieceMaterial(materialTier = 'wood', variant = 'primary') {
  const tex = getTextures();
  if (materialTier === 'wood') {
    if (variant === 'accent') {
      return new THREE.MeshPhysicalMaterial({
        color: 0xc59356,
        metalness: 0.55,
        roughness: 0.34,
        clearcoat: 0.4,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      map: tex.woodMap,
      bumpMap: tex.woodBump,
      bumpScale: 0.022,
      color: 0xd9a87c,
      metalness: 0.06,
      roughness: 0.38,
      clearcoat: 0.58,
      clearcoatRoughness: 0.24,
    });
  }

  if (materialTier === 'metal') {
    if (variant === 'accent') {
      return new THREE.MeshPhysicalMaterial({
        color: 0x7fb8eb,
        metalness: 0.95,
        roughness: 0.16,
        emissive: 0x15304a,
        emissiveIntensity: 0.35,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      map: tex.metalMap,
      bumpMap: tex.metalBump,
      bumpScale: 0.012,
      color: 0xd8e4f0,
      metalness: 0.94,
      roughness: 0.19,
      clearcoat: 0.45,
      clearcoatRoughness: 0.15,
    });
  }

  if (materialTier === 'gold') {
    if (variant === 'accent') {
      return new THREE.MeshPhysicalMaterial({
        color: 0xfff0be,
        metalness: 1.0,
        roughness: 0.09,
        emissive: 0x5c3c08,
        emissiveIntensity: 0.32,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      bumpMap: tex.metalBump,
      bumpScale: 0.007,
      color: 0xf4c45a,
      metalness: 1.0,
      roughness: 0.14,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
      emissive: 0x362100,
      emissiveIntensity: 0.18,
    });
  }

  // IMMORTAL — Roi Immortel : obsidienne noire profonde, reflets rouge sang sombres et dominateurs
  getRenderer();
  if (variant === 'accent') {
    return new THREE.MeshPhysicalMaterial({
      color: 0x160507,
      metalness: 0.88,
      roughness: 0.24,
      emissive: 0x6b0810,
      emissiveIntensity: 0.52,
      clearcoat: 0.65,
      envMap: sharedImmortalEnvMap,
      envMapIntensity: 1.15,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    bumpMap: tex.metalBump,
    bumpScale: 0.008,
    color: 0x060608,
    metalness: 0.72,
    roughness: 0.30,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    emissive: 0xffffff,
    emissiveMap: tex.immortalEmissive,
    emissiveIntensity: 0.38,
    envMap: sharedImmortalEnvMap,
    envMapIntensity: 1.1,
  });
}

function latheFromProfile(points, segments = 64) {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

// Sculptures 3D haute définition des 6 pièces officielles Staunton
export function createChessPiece3D(pieceType = 'pawn', materialTier = 'wood') {
  const group = new THREE.Group();
  const mainMat = createPieceMaterial(materialTier, 'primary');
  const accentMat = createPieceMaterial(materialTier, 'accent');

  const addMesh = (geo, mat = mainMat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Socle royal commun à toutes les pièces Staunton (avec anneau d'accent)
  const baseProfile = [
    [0.001, 0.0],
    [0.92, 0.0],
    [0.95, 0.07],
    [0.90, 0.15],
    [0.78, 0.21],
    [0.82, 0.27],
    [0.72, 0.34],
    [0.58, 0.42],
  ];

  if (pieceType === 'pawn') {
    const profile = [
      ...baseProfile,
      [0.49, 0.58],
      [0.39, 0.88],
      [0.33, 1.18],
      [0.30, 1.42],
      [0.46, 1.50],
      [0.48, 1.56],
      [0.31, 1.62],
      [0.24, 1.70],
      [0.001, 1.72],
    ];
    addMesh(latheFromProfile(profile, 64));
    // Tête sphérique polie
    addMesh(new THREE.SphereGeometry(0.42, 48, 36), mainMat, [0, 2.04, 0]);
    // Bague d'ornement au col et au pied
    addMesh(new THREE.TorusGeometry(0.45, 0.032, 20, 56), accentMat, [0, 1.53, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.84, 0.025, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);
  } else if (pieceType === 'knight') {
    // Socle tourné Staunton
    const pedestal = [
      ...baseProfile,
      [0.55, 0.56],
      [0.60, 0.64],
      [0.50, 0.72],
      [0.001, 0.73],
    ];
    addMesh(latheFromProfile(pedestal, 64));
    addMesh(new THREE.TorusGeometry(0.57, 0.032, 18, 56), accentMat, [0, 0.63, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.84, 0.025, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);

    // Tête et encolure sculptées du Cavalier Staunton
    const shape = new THREE.Shape();
    shape.moveTo(-0.40, 0.68);
    shape.bezierCurveTo(-0.50, 1.05, -0.54, 1.52, -0.38, 1.98);
    shape.bezierCurveTo(-0.28, 2.28, -0.10, 2.48, 0.08, 2.58);
    // Oreille arrière dressée
    shape.lineTo(0.04, 2.78);
    shape.lineTo(0.20, 2.60);
    // Front et chanfrein racé jusqu'au museau
    shape.bezierCurveTo(0.38, 2.50, 0.56, 2.24, 0.68, 1.95);
    shape.bezierCurveTo(0.73, 1.82, 0.66, 1.70, 0.54, 1.68);
    // Bouche / mâchoire ciselée
    shape.lineTo(0.38, 1.75);
    shape.lineTo(0.50, 1.60);
    shape.bezierCurveTo(0.42, 1.50, 0.22, 1.52, 0.14, 1.62);
    // Gorge et poitrail bombé
    shape.bezierCurveTo(0.16, 1.36, 0.38, 1.08, 0.36, 0.68);
    shape.closePath();

    const headGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 8,
      steps: 2,
      bevelSize: 0.11,
      bevelThickness: 0.12,
      curveSegments: 32,
    });
    headGeo.center();
    // Affiner le museau vers l'avant (taper 3D anatomique)
    const pos = headGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const forwardFactor = THREE.MathUtils.clamp((x + 0.2) / 0.9, 0, 1);
      const topFactor = THREE.MathUtils.clamp((y + 0.5) / 1.8, 0, 1);
      const zScale = 1 - forwardFactor * 0.46 - topFactor * 0.12;
      pos.setZ(i, z * zScale);
    }
    headGeo.computeVertexNormals();
    addMesh(headGeo, mainMat, [0.04, 1.66, 0]);

    // Crinière royale crantée le long de la nuque
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const angle = 0.2 + t * 0.95;
      const mx = -0.36 + Math.sin(t * 1.35) * 0.24;
      const my = 1.05 + t * 1.32;
      addMesh(
        new THREE.ConeGeometry(0.095 - t * 0.02, 0.24, 16),
        accentMat,
        [mx, my, 0],
        [0, 0, angle],
        [1, 1, 0.65]
      );
    }
    // Deux oreilles 3D symétriques + yeux lumineux subtils
    addMesh(new THREE.ConeGeometry(0.07, 0.24, 16), mainMat, [0.06, 2.66, 0.11], [0.15, 0, -0.18]);
    addMesh(new THREE.ConeGeometry(0.07, 0.24, 16), mainMat, [0.06, 2.66, -0.11], [-0.15, 0, -0.18]);
    addMesh(new THREE.SphereGeometry(0.042, 16, 16), accentMat, [0.28, 2.22, 0.155]);
    addMesh(new THREE.SphereGeometry(0.042, 16, 16), accentMat, [0.28, 2.22, -0.155]);
  } else if (pieceType === 'bishop') {
    const stem = [
      ...baseProfile,
      [0.48, 0.62],
      [0.37, 0.98],
      [0.30, 1.38],
      [0.28, 1.66],
      [0.46, 1.74],
      [0.48, 1.81],
      [0.32, 1.88],
      [0.001, 1.90],
    ];
    addMesh(latheFromProfile(stem, 64));
    addMesh(new THREE.TorusGeometry(0.46, 0.032, 20, 56), accentMat, [0, 1.78, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.84, 0.025, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);

    // Mitre ogivale sculptée avec véritable entaille diagonale 3D
    const mitreProfile = [];
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      const y = t * 0.88;
      const r = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.43;
      mitreProfile.push([Math.max(0.002, r), y]);
    }
    const mitreGeo = latheFromProfile(mitreProfile, 72);
    const mpos = mitreGeo.attributes.position;
    const nx = Math.cos(0.68), ny = Math.sin(0.68);
    for (let i = 0; i < mpos.count; i++) {
      const x = mpos.getX(i);
      const y = mpos.getY(i);
      const z = mpos.getZ(i);
      const d = (x - 0.08) * nx + (y - 0.52) * ny;
      if (Math.abs(d) < 0.075 && x > -0.02 && y > 0.30 && y < 0.78) {
        const depthFactor = 1 - Math.pow(Math.abs(d) / 0.075, 2);
        const shrink = 1 - depthFactor * 0.52;
        mpos.setX(i, x * shrink);
        mpos.setZ(i, z * shrink);
      }
    }
    mitreGeo.computeVertexNormals();
    addMesh(mitreGeo, mainMat, [0, 1.84, 0]);
    addMesh(new THREE.SphereGeometry(0.11, 28, 24), accentMat, [0, 2.77, 0]);
  } else if (pieceType === 'rook') {
    const tower = [
      ...baseProfile,
      [0.56, 0.60],
      [0.50, 1.02],
      [0.46, 1.48],
      [0.45, 1.78],
      [0.57, 1.88],
      [0.60, 1.98],
      [0.56, 2.16],
      [0.40, 2.16],
      [0.40, 2.02],
      [0.001, 2.02],
    ];
    addMesh(latheFromProfile(tower, 64));
    addMesh(new THREE.TorusGeometry(0.57, 0.03, 18, 56), accentMat, [0, 1.93, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.84, 0.025, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);

    // 6 créneaux de rempart incurvés en couronne 3D
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const crenel = new THREE.CylinderGeometry(0.58, 0.57, 0.26, 16, 1, false, a, (Math.PI * 2) / 9.5);
      addMesh(crenel, mainMat, [0, 2.28, 0]);
      // Chapeau plein de chaque créneau
      const mid = a + Math.PI / 9.5;
      addMesh(
        new THREE.BoxGeometry(0.24, 0.26, 0.16),
        mainMat,
        [Math.sin(mid) * 0.49, 2.28, Math.cos(mid) * 0.49],
        [0, mid, 0]
      );
    }
  } else if (pieceType === 'queen') {
    const body = [
      ...baseProfile,
      [0.50, 0.62],
      [0.39, 1.08],
      [0.31, 1.56],
      [0.29, 1.88],
      [0.48, 1.96],
      [0.50, 2.03],
      [0.35, 2.10],
      [0.43, 2.34],
      [0.54, 2.54],
      [0.36, 2.54],
      [0.001, 2.45],
    ];
    addMesh(latheFromProfile(body, 64));
    addMesh(new THREE.TorusGeometry(0.49, 0.032, 20, 64), accentMat, [0, 2.00, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.85, 0.026, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);

    // Couronne impériale à 8 pointes perlées + dôme central
    addMesh(new THREE.SphereGeometry(0.33, 36, 28), mainMat, [0, 2.52, 0], [0, 0, 0], [1, 0.72, 1]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = Math.cos(a) * 0.46;
      const rz = Math.sin(a) * 0.46;
      addMesh(new THREE.ConeGeometry(0.085, 0.28, 18), accentMat, [rx, 2.66, rz], [Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24]);
      addMesh(new THREE.SphereGeometry(0.052, 16, 16), accentMat, [Math.cos(a) * 0.51, 2.80, Math.sin(a) * 0.51]);
    }
    addMesh(new THREE.SphereGeometry(0.11, 24, 24), accentMat, [0, 2.84, 0]);
  } else if (pieceType === 'king') {
    const body = [
      ...baseProfile,
      [0.52, 0.64],
      [0.41, 1.14],
      [0.33, 1.66],
      [0.31, 1.98],
      [0.52, 2.06],
      [0.54, 2.14],
      [0.37, 2.22],
      [0.44, 2.48],
      [0.56, 2.72],
      [0.48, 2.78],
      [0.001, 2.76],
    ];
    addMesh(latheFromProfile(body, 64));
    addMesh(new THREE.TorusGeometry(0.52, 0.036, 20, 64), accentMat, [0, 2.10, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.54, 0.028, 20, 64), accentMat, [0, 2.73, 0], [Math.PI / 2, 0, 0]);
    addMesh(new THREE.TorusGeometry(0.86, 0.028, 18, 64), accentMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]);

    // 12 fleurons de couronne royale
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      addMesh(
        new THREE.OctahedronGeometry(0.065, 0),
        accentMat,
        [Math.cos(a) * 0.52, 2.80, Math.sin(a) * 0.52],
        [0, -a, 0],
        [0.8, 1.4, 0.8]
      );
    }
    // Dôme royal + Croix pattée 3D au sommet
    addMesh(new THREE.SphereGeometry(0.36, 36, 24), mainMat, [0, 2.72, 0], [0, 0, 0], [1, 0.62, 1]);
    addMesh(new THREE.SphereGeometry(0.11, 24, 24), accentMat, [0, 2.96, 0]);
    addMesh(new THREE.BoxGeometry(0.11, 0.44, 0.11), accentMat, [0, 3.22, 0]);
    addMesh(new THREE.BoxGeometry(0.34, 0.11, 0.11), accentMat, [0, 3.26, 0]);

    // Couronne de fer noir flottante pour le Roi Immortel
    if (materialTier === 'immortal') {
      const haloCrown = new THREE.Group();
      haloCrown.name = 'immortalCrown';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 16, 64), mainMat);
      ring.rotation.x = Math.PI / 2;
      haloCrown.add(ring);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), i % 2 === 0 ? accentMat : mainMat);
        spike.position.set(Math.cos(a) * 0.44, 0.09, Math.sin(a) * 0.44);
        spike.scale.set(0.62, 2.05, 0.62);
        haloCrown.add(spike);
      }
      haloCrown.position.y = 3.58;
      group.add(haloCrown);
    }
  }

  return group;
}

function createPedestal(materialTier = 'wood') {
  const group = new THREE.Group();
  const tex = getTextures();

  const colors = {
    wood: { stone: 0x1c1815, trim: 0xc58d52, seal: 0xd99b56 },
    metal: { stone: 0x151a22, trim: 0x99bddf, seal: 0x8bc8ff },
    gold: { stone: 0x181510, trim: 0xf4c45a, seal: 0xffd670 },
    immortal: { stone: 0x090708, trim: 0x7c0d16, seal: 0x9e111c },
  }[materialTier] || { stone: 0x1c1815, trim: 0xc58d52, seal: 0xd99b56 };

  const baseMat = new THREE.MeshPhysicalMaterial({
    color: colors.stone,
    metalness: 0.45,
    roughness: 0.36,
    clearcoat: 0.5,
  });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: colors.trim,
    metalness: 0.92,
    roughness: 0.18,
    emissive: colors.trim,
    emissiveIntensity: materialTier === 'immortal' ? 0.55 : 0.14,
  });

  const topSlab = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.62, 0.24, 64), baseMat);
  topSlab.position.y = -0.12;
  topSlab.receiveShadow = true;
  group.add(topSlab);

  const lowerSlab = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.95, 0.34, 64), baseMat);
  lowerSlab.position.y = -0.40;
  lowerSlab.receiveShadow = true;
  group.add(lowerSlab);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.50, 0.028, 16, 72), trimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.01;
  group.add(rim);

  const sealMat = new THREE.MeshBasicMaterial({
    map: tex.sealMap,
    color: colors.seal,
    transparent: true,
    opacity: materialTier === 'immortal' ? 0.46 : materialTier === 'gold' ? 0.62 : 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 2.85), sealMat);
  seal.rotation.x = -Math.PI / 2;
  seal.position.y = 0.006;
  seal.name = 'floorSeal';
  group.add(seal);

  return group;
}

// Monte la scène 3D personnelle du QG avec effets adaptés au grade et à la matière
export function mountHQScene(container, { piece = 'pawn', material = 'wood' } = {}) {
  if (!container) return;
  stopActiveScene();

  const renderer = getRenderer();
  const tex = getTextures();
  const scene = new THREE.Scene();
  const isImmortal = material === 'immortal';
  scene.environment = isImmortal ? sharedImmortalEnvMap : sharedEnvMap;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const isTallPiece = piece === 'king' || piece === 'queen';
  const targetY = isImmortal ? 1.88 : isTallPiece ? 1.48 : 1.24;
  if (isImmortal) {
    // Vue en contre-plongée (un peu d'en bas) pour rendre le Roi Noir imposant et dominateur
    camera.position.set(0, 0.62, 6.45);
    camera.lookAt(0, targetY, 0);
  } else {
    camera.position.set(0, targetY + 0.55, isTallPiece ? 6.65 : 6.0);
    camera.lookAt(0, targetY, 0);
  }

  // Éclairage cinématique adapté à la matière
  const palette = {
    wood: { key: 0xffdfb8, rim: 0xd98a46, fill: 0x5c7c72, particle: 0xf0b26a, count: 90 },
    metal: { key: 0xeaf4ff, rim: 0x6cb8ff, fill: 0x8ea4bd, particle: 0xaad8ff, count: 120 },
    gold: { key: 0xfff0c8, rim: 0xffbe42, fill: 0x9c6e1e, particle: 0xffd978, count: 185 },
    immortal: { key: 0xd8a6ad, rim: 0xd11320, fill: 0x9e0b16, particle: 0xc91e2b, count: 78 },
  }[material] || { key: 0xffdfb8, rim: 0xd98a46, fill: 0x5c7c72, particle: 0xf0b26a, count: 90 };

  scene.add(new THREE.AmbientLight(isImmortal ? 0x260508 : 0xffffff, isImmortal ? 0.24 : 0.35));

  const keyLight = new THREE.SpotLight(palette.key, isImmortal ? 9.5 : 30, 22, Math.PI / 4, 0.65, 1.35);
  keyLight.position.set(3.6, isImmortal ? 5.6 : 7.2, 4.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(palette.rim, isImmortal ? 32 : 15, 18, 1.35);
  rimLight.position.set(-3.4, 3.2, -3.1);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(palette.fill, isImmortal ? 26 : 9, 16, 1.4);
  fillLight.position.set(3.2, 2.1, -2.9);
  scene.add(fillLight);

  const root = new THREE.Group();
  scene.add(root);

  const pedestal = createPedestal(material);
  root.add(pedestal);

  const pieceHolder = new THREE.Group();
  const pieceMesh = createChessPiece3D(piece, material);
  pieceHolder.add(pieceMesh);
  root.add(pieceHolder);

  // Anneaux orbitaux 3D autour de la pièce (1 seul anneau d'éclipse sombre et lent pour le Roi Immortel)
  const ringsGroup = new THREE.Group();
  root.add(ringsGroup);
  const ringCount = isImmortal ? 1 : material === 'gold' ? 2 : 1;
  for (let i = 0; i < ringCount; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: isImmortal ? 0x990e19 : palette.rim,
      transparent: true,
      opacity: isImmortal ? 0.36 : material === 'gold' ? 0.36 : 0.24,
      blending: THREE.AdditiveBlending,
    });
    const torus = new THREE.Mesh(new THREE.TorusGeometry((isImmortal ? 2.15 : 2.05) + i * 0.34, 0.012, 12, 96), rMat);
    torus.position.y = isImmortal ? 1.72 : targetY;
    torus.rotation.set(isImmortal ? 1.36 : 1.12 + i * 0.45, i * 0.7, i * 0.35);
    ringsGroup.add(torus);
  }

  // Nuage de particules 3D (braises rouges lentes pour le Roi Immortel)
  const pCount = palette.count;
  const pPositions = new Float32Array(pCount * 3);
  const pSeeds = new Float32Array(pCount * 4);
  for (let i = 0; i < pCount; i++) {
    const r = 0.78 + Math.random() * (isImmortal ? 2.35 : 2.1);
    const theta = Math.random() * Math.PI * 2;
    const y = Math.random() * 4.2;
    pPositions[i * 3] = Math.cos(theta) * r;
    pPositions[i * 3 + 1] = y;
    pPositions[i * 3 + 2] = Math.sin(theta) * r;
    pSeeds[i * 4] = r;
    pSeeds[i * 4 + 1] = theta;
    pSeeds[i * 4 + 2] = 0.25 + Math.random() * 0.75;
    pSeeds[i * 4 + 3] = y;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat = new THREE.PointsMaterial({
    map: tex.sparkMap,
    color: palette.particle,
    size: isImmortal ? 0.095 : material === 'gold' ? 0.12 : 0.095,
    transparent: true,
    opacity: isImmortal ? 0.62 : 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  root.add(particles);

  // AMBIANCE OBSCURE ET DOMINATRICE DU ROI IMMORTEL (Fond rouge sang profond, roi noir, mouvements lents et lourds)
  let immortalFX = null;
  if (isImmortal) {
    immortalFX = { shards: [], pulseRing: null, eclipseBackdrop: null, backLight: null };

    // 1. Halo d'éclipse rouge sang derrière la silhouette noire du Roi
    const backdropMat = new THREE.MeshBasicMaterial({
      map: tex.crimsonHaloMap,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 7.8), backdropMat);
    backdrop.position.set(0, 2.05, -2.55);
    backdrop.lookAt(camera.position);
    scene.add(backdrop);
    immortalFX.eclipseBackdrop = backdrop;

    // Contre-jour rouge sang direct derrière le Roi Noir
    const backLight = new THREE.PointLight(0xc4101d, 24, 14, 1.35);
    backLight.position.set(0, 1.95, -2.1);
    scene.add(backLight);
    immortalFX.backLight = backLight;

    // 2. 6 Monolithes d'obsidienne noire en orbite très lente et solennelle
    const shardMat = new THREE.MeshPhysicalMaterial({
      color: 0x070709,
      emissive: 0x4d060b,
      emissiveIntensity: 0.36,
      metalness: 0.82,
      roughness: 0.26,
      clearcoat: 0.6,
      envMap: sharedImmortalEnvMap,
    });
    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), shardMat);
      shard.scale.set(0.58, 2.45, 0.58);
      root.add(shard);
      immortalFX.shards.push({ mesh: shard, idx: i });
    }

    // 3. Onde sombre écarlate lente au sol
    const swMat = new THREE.MeshBasicMaterial({
      color: 0x8f0d17,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sw = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.04, 64), swMat);
    sw.rotation.x = -Math.PI / 2;
    sw.position.y = 0.025;
    root.add(sw);
    immortalFX.pulseRing = sw;
  }

  // Rotation tactile / souris fluide + auto-rotation majestueuse
  container.innerHTML = '';
  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'pan-y';
  container.appendChild(canvas);

  let dragging = false;
  let lastX = 0;
  let userYaw = 0.35;
  let velocityYaw = 0;

  const onDown = e => {
    dragging = true;
    lastX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
  };
  const onMove = e => {
    if (!dragging) return;
    const x = e.clientX ?? e.touches?.[0]?.clientX ?? lastX;
    const dx = x - lastX;
    lastX = x;
    velocityYaw = dx * 0.012;
    userYaw += velocityYaw;
  };
  const onUp = () => { dragging = false; };

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const resize = () => {
    const w = Math.max(120, container.clientWidth);
    const h = Math.max(120, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let raf = 0;
  let frame = 0;
  const start = performance.now();

  const tick = now => {
    raf = requestAnimationFrame(tick);
    frame++;
    const t = (now - start) * 0.001;

    if (!dragging) {
      userYaw += (isImmortal ? 0.0014 : 0.0052) + velocityYaw;
      velocityYaw *= 0.92;
    }
    pieceHolder.rotation.y = userYaw;
    pieceHolder.position.y = isImmortal
      ? 0.08 + Math.sin(t * 0.55) * 0.032
      : Math.sin(t * 1.6) * 0.035;

    const seal = pedestal.getObjectByName('floorSeal');
    if (seal) seal.rotation.z = t * (isImmortal ? 0.06 : 0.2);

    ringsGroup.children.forEach((ring, i) => {
      if (isImmortal) {
        ring.rotation.z = t * 0.07;
        ring.rotation.x = 1.36 + Math.sin(t * 0.32) * 0.05;
      } else {
        ring.rotation.z = t * (0.35 + i * 0.22) * (i % 2 === 0 ? 1 : -1);
        ring.rotation.x = 1.12 + i * 0.45 + Math.sin(t * 0.9 + i) * 0.16;
      }
    });

    // Animation des particules (braises rouges très lentes pour le Roi Immortel)
    const attr = pGeo.attributes.position;
    for (let i = 0; i < pCount; i++) {
      const baseR = pSeeds[i * 4];
      const baseTheta = pSeeds[i * 4 + 1];
      const speed = pSeeds[i * 4 + 2];
      const y = (pSeeds[i * 4 + 3] + t * speed * (isImmortal ? 0.14 : 0.45)) % 4.2;
      const swirl = isImmortal ? t * 0.06 + y * 0.12 : t * 0.28;
      attr.setXYZ(i, Math.cos(baseTheta + swirl) * baseR, y - 0.15, Math.sin(baseTheta + swirl) * baseR);
    }
    attr.needsUpdate = true;

    if (immortalFX) {
      const crown = pieceMesh.getObjectByName('immortalCrown');
      if (crown) {
        crown.rotation.y = -t * 0.18;
        crown.position.y = 3.58 + Math.sin(t * 0.65) * 0.024;
      }
      immortalFX.shards.forEach(({ mesh, idx }) => {
        const a = (idx / 6) * Math.PI * 2 + t * 0.11;
        const rad = 2.08 + Math.sin(t * 0.45 + idx) * 0.08;
        mesh.position.set(Math.cos(a) * rad, 0.95 + Math.sin(t * 0.52 + idx * 1.1) * 0.18, Math.sin(a) * rad);
        mesh.rotation.y = -a;
        mesh.rotation.z = Math.sin(t * 0.4 + idx) * 0.08;
      });

      const prog = (t * 0.15) % 1;
      const sc = 0.85 + prog * 1.85;
      immortalFX.pulseRing.scale.set(sc, sc, 1);
      immortalFX.pulseRing.material.opacity = (1 - prog) * 0.26;

      immortalFX.eclipseBackdrop.material.opacity = 0.82 + Math.sin(t * 0.5) * 0.08;
      immortalFX.backLight.intensity = 23 + Math.sin(t * 0.5) * 3.5;
    }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  activeController = {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (canvas.parentNode === container) container.removeChild(canvas);
    },
  };
}

// Monte la scène 3D du Salon de Compétition (Duel 1v1, Survie avec Pions, Tournoi Suisse avec Pions)
export function mountArenaScene(container, room) {
  if (!container || !room) return;
  stopActiveScene();

  const renderer = getRenderer();
  const tex = getTextures();
  const scene = new THREE.Scene();
  scene.environment = sharedEnvMap;

  const mode = room.settings?.mode || 'duel';
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);

  if (mode === 'duel') {
    camera.position.set(0, 5.2, 8.6);
    camera.lookAt(0, 0.8, 0);
  } else if (mode === 'hill') {
    camera.position.set(0, 5.6, 10.4);
    camera.lookAt(0, 1.3, 0);
  } else {
    camera.position.set(0, 6.0, 11.2);
    camera.lookAt(0, 1.2, 0);
  }

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const spot = new THREE.SpotLight(0xffe7bd, 38, 30, Math.PI / 3.2, 0.5, 1.2);
  spot.position.set(4, 11, 6);
  spot.castShadow = true;
  scene.add(spot);

  const rimA = new THREE.PointLight(0xd8a852, 16, 20);
  rimA.position.set(-6, 4, -4);
  scene.add(rimA);
  const rimB = new THREE.PointLight(0x6bb8ff, 12, 20);
  rimB.position.set(6, 3, -5);
  scene.add(rimB);

  const world = new THREE.Group();
  scene.add(world);

  // Sol d'arène circulaire sombre
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.6, 0.3, 72),
    new THREE.MeshPhysicalMaterial({ color: 0x101317, metalness: 0.5, roughness: 0.42, clearcoat: 0.4 })
  );
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  world.add(floor);

  const actors = [];

  if (mode === 'duel') {
    // Échiquier 3D face-à-face façon grand duel avec la pièce personnelle de chaque joueur
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.24, 5.2),
      new THREE.MeshPhysicalMaterial({ color: 0x1b1713, metalness: 0.4, roughness: 0.35 })
    );
    frame.position.y = 0.06;
    world.add(frame);

    const lightSq = new THREE.MeshStandardMaterial({ color: 0xd9ceb6, roughness: 0.35, metalness: 0.08 });
    const darkSq = new THREE.MeshStandardMaterial({ color: 0x586352, roughness: 0.42, metalness: 0.12 });
    const sqGeo = new THREE.BoxGeometry(0.58, 0.06, 0.58);
    for (let x = 0; x < 8; x++) {
      for (let z = 0; z < 8; z++) {
        const sq = new THREE.Mesh(sqGeo, (x + z) % 2 === 0 ? lightSq : darkSq);
        sq.position.set((x - 3.5) * 0.58, 0.19, (z - 3.5) * 0.58);
        sq.receiveShadow = true;
        world.add(sq);
      }
    }

    const p1 = room.players[0];
    const p2 = room.players[1];
    if (p1) {
      const m1 = createChessPiece3D(p1.piece || 'pawn', p1.material || 'wood');
      m1.position.set(-1.35, 0.22, 1.15);
      m1.rotation.y = 0.72;
      m1.scale.setScalar(0.88);
      world.add(m1);
      actors.push({ mesh: m1, label: p1.name, sub: p1.rankTitle || 'Novice', topOffset: 2.5 });
    }
    if (p2) {
      const m2 = createChessPiece3D(p2.piece || 'pawn', p2.material || 'wood');
      m2.position.set(1.35, 0.22, -1.15);
      m2.rotation.y = -2.42;
      m2.scale.setScalar(0.88);
      world.add(m2);
      actors.push({ mesh: m2, label: p2.name, sub: p2.rankTitle || 'Challenger', topOffset: 2.5 });
    }
  } else if (mode === 'hill') {
    // SURVIE : Trône central surélevé + File d'attente. TOUS les inscrits apparaissent avec le PION !
    const goldTrim = new THREE.MeshPhysicalMaterial({ color: 0xe6be63, metalness: 0.95, roughness: 0.18 });
    const stoneMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1720, metalness: 0.45, roughness: 0.35 });
    [
      [2.5, 2.8, 0.45, 0.22],
      [1.85, 2.1, 0.55, 0.72],
      [1.22, 1.42, 0.75, 1.37],
    ].forEach(([rt, rb, h, y]) => {
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 8), stoneMat);
      tier.position.set(0, y, -0.9);
      tier.receiveShadow = true;
      world.add(tier);
    });
    const throneRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.035, 16, 48), goldTrim);
    throneRing.rotation.x = Math.PI / 2;
    throneRing.position.set(0, 1.75, -0.9);
    world.add(throneRing);

    const hill = room.hill || { championId: room.players[0]?.id, streak: 0, queue: room.players.slice(1).map(p => p.id) };
    const champ = room.players.find(p => p.id === hill.championId) || room.players[0];
    const challengers = (hill.queue?.length
      ? hill.queue.map(id => room.players.find(p => p.id === id)).filter(Boolean)
      : room.players.filter(p => p.id !== champ?.id));

    if (champ) {
      // Le champion inscrit apparaît avec le Pion (dont l'aura s'embrase selon sa série en Survie)
      const streakTier = hill.streak >= 6 ? 'immortal' : hill.streak >= 2 ? 'gold' : hill.streak >= 1 ? 'metal' : 'wood';
      const champPawn = createChessPiece3D('pawn', streakTier);
      champPawn.position.set(0, 1.76, -0.9);
      champPawn.scale.setScalar(0.96);
      world.add(champPawn);
      actors.push({
        mesh: champPawn,
        label: `♛ ${champ.name}`,
        sub: hill.streak ? `SÉRIE : ${hill.streak} VICTOIRE${hill.streak > 1 ? 'S' : ''}` : 'SUR LE TRÔNE',
        topOffset: 2.5,
      });
    }

    challengers.forEach((pl, idx) => {
      const count = Math.max(1, challengers.length);
      const spread = Math.min(Math.PI * 0.82, Math.max(0.5, (count - 1) * 0.42));
      const angle = count === 1 ? 0 : -spread / 2 + (idx / (count - 1)) * spread;
      const rad = 3.55;
      const x = Math.sin(angle) * rad;
      const z = Math.cos(angle) * rad - 0.5;

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.18, 32), stoneMat);
      pad.position.set(x, 0.04, z);
      world.add(pad);

      // Règle stricte : les inscrits apparaissent avec le Pion
      const pawn = createChessPiece3D('pawn', 'wood');
      pawn.position.set(x, 0.13, z);
      pawn.scale.setScalar(0.74);
      world.add(pawn);
      actors.push({
        mesh: pawn,
        label: pl.name,
        sub: idx === 0 ? 'PROCHAIN CHALLENGER' : `FILE #${idx + 1}`,
        topOffset: 2.0,
      });
    });
  } else {
    // TOURNOI SUISSE : Podium 3D évolutif selon les points en direct — TOUS les inscrits apparaissent avec le Pion !
    const standings = getDisplayStandings(room);
    const total = standings.length;
    standings.forEach((entry, rankIdx) => {
      const colOffset = rankIdx === 0 ? 0 : (rankIdx % 2 === 1 ? -1 : 1) * Math.ceil(rankIdx / 2);
      const spacing = total > 5 ? 1.28 : 1.58;
      const x = colOffset * spacing;
      const z = Math.abs(colOffset) * 0.48 - 0.4;
      const pts = entry.points || 0;
      const height = Math.max(0.38, (rankIdx === 0 ? 1.85 : Math.max(0.42, 1.45 - rankIdx * 0.18)) + pts * 0.28);

      const pillarMat = new THREE.MeshPhysicalMaterial({
        color: rankIdx === 0 ? 0x2a2214 : 0x171b22,
        metalness: 0.55,
        roughness: 0.3,
      });
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.76, height, 6), pillarMat);
      pillar.position.set(x, height / 2 - 0.05, z);
      world.add(pillar);

      const capMat = new THREE.MeshBasicMaterial({
        color: rankIdx === 0 ? 0xf4c45a : rankIdx === 1 ? 0xb9cbe0 : 0xb87e4b,
      });
      const cap = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.025, 12, 6), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(x, height - 0.05, z);
      world.add(cap);

      // Règle stricte : les inscrits apparaissent avec le Pion
      const tierMat = rankIdx === 0 && pts > 0 ? 'gold' : rankIdx === 1 && pts > 0 ? 'metal' : 'wood';
      const pawn = createChessPiece3D('pawn', tierMat);
      pawn.position.set(x, height - 0.04, z);
      pawn.scale.setScalar(rankIdx === 0 ? 0.84 : 0.72);
      world.add(pawn);

      actors.push({
        mesh: pawn,
        label: `#${rankIdx + 1} ${entry.name}`,
        sub: `${pts} PT${pts > 1 ? 'S' : ''}`,
        topOffset: 2.15,
      });
    });
  }

  // Particules d'arène
  const pCount = 90;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 11;
    pPos[i * 3 + 1] = Math.random() * 4.5;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 9;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMesh = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      map: tex.sparkMap,
      color: 0xf2c977,
      size: 0.11,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  world.add(pMesh);

  // Calque d'étiquettes 3D projetées au-dessus de chaque pièce
  container.innerHTML = '';
  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.appendChild(canvas);

  const labelOverlay = document.createElement('div');
  labelOverlay.className = 'arena-3d-labels';
  const labelEls = actors.map(a => {
    const el = document.createElement('div');
    el.className = 'arena-tag';
    el.innerHTML = `<b>${escapeHtml(a.label)}</b><small>${escapeHtml(a.sub)}</small>`;
    labelOverlay.appendChild(el);
    return { ...a, el };
  });
  container.appendChild(labelOverlay);

  const resize = () => {
    const w = Math.max(120, container.clientWidth);
    const h = Math.max(120, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let raf = 0;
  const start = performance.now();
  const projVec = new THREE.Vector3();

  const tick = now => {
    raf = requestAnimationFrame(tick);
    const t = (now - start) * 0.001;

    world.rotation.y = Math.sin(t * 0.35) * 0.16;
    pMesh.rotation.y = t * 0.08;

    const w = container.clientWidth;
    const h = container.clientHeight;
    labelEls.forEach(item => {
      item.mesh.getWorldPosition(projVec);
      projVec.y += item.topOffset;
      projVec.project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      item.el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    });

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  activeController = {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (canvas.parentNode === container) container.removeChild(canvas);
      labelOverlay.remove();
    },
  };
}

export function unmount3D() {
  stopActiveScene();
}

export function mountMoment3D(container, { type = 'check', piece = 'queen' } = {}) {
  if (!container) return;
  stopActiveScene();

  const renderer = getRenderer();
  const tex = getTextures();
  const scene = new THREE.Scene();
  scene.environment = sharedEnvMap;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  camera.position.set(0, 1.8, 6.2);
  camera.lookAt(0, 1.35, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.PointLight(type === 'check' ? 0xff6b57 : 0xffe08a, 34, 18);
  key.position.set(2.5, 4.5, 4);
  scene.add(key);
  const rim = new THREE.PointLight(type === 'mate' ? 0xc57aff : 0xffaa3b, 24, 16);
  rim.position.set(-3, 2.5, -2);
  scene.add(rim);

  const modelType = type === 'promotion'
    ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[piece] || 'queen')
    : 'king';
  const matTier = type === 'mate' ? 'immortal' : 'gold';
  const mesh = createChessPiece3D(modelType, matTier);
  scene.add(mesh);

  const count = 120;
  const pos = new Float32Array(count * 3);
  const vel = [];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = 0;
    pos[i * 3 + 1] = 1.4;
    pos[i * 3 + 2] = 0;
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 3.2;
    vel.push([Math.cos(a) * sp, (Math.random() - 0.25) * 3.0, Math.sin(a) * sp]);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      map: tex.sparkMap,
      color: type === 'check' ? 0xff7b66 : 0xffdf80,
      size: 0.18,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(pts);

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  container.prepend(canvas);

  const w = Math.max(180, container.clientWidth);
  const h = Math.max(180, container.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  let raf = 0;
  const start = performance.now();
  const tick = now => {
    const dt = (now - start) * 0.001;
    if (dt > 1.75) {
      stopActiveScene();
      return;
    }
    raf = requestAnimationFrame(tick);
    const pop = Math.min(1, dt * 4.2);
    mesh.scale.setScalar(0.65 + pop * 0.42);
    mesh.rotation.y = dt * 3.6;
    mesh.rotation.z = type === 'check' ? Math.sin(dt * 26) * 0.14 : 0;

    const attr = pGeo.attributes.position;
    for (let i = 0; i < count; i++) {
      attr.setXYZ(i, vel[i][0] * dt, 1.3 + vel[i][1] * dt - 1.2 * dt * dt, vel[i][2] * dt);
    }
    attr.needsUpdate = true;
    pts.material.opacity = Math.max(0, 1 - dt / 1.7);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  activeController = {
    dispose() {
      cancelAnimationFrame(raf);
      if (canvas.parentNode === container) container.removeChild(canvas);
    },
  };
}

function getDisplayStandings(room) {
  const scores = room.swiss?.scores || {};
  return [...(room.players || [])]
    .map(p => ({ ...p, points: scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points || (b.elo || 800) - (a.elo || 800));
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
