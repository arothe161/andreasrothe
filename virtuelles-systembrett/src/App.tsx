import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Figure = { id: number; name: string; kind: string; color: string; x: number; y: number; angle: number };
const hasFacing = (figure: Figure | undefined) => !!figure && ['Große Figur', 'Kleine Figur', 'Zylinderfigur', 'Zylinderfigur klein'].includes(figure.kind);
const isSmallFigure = (figure: Figure | undefined) => !!figure && ['Kleine Figur', 'Zylinderfigur klein'].includes(figure.kind);
const normalizeAngle = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
const colors = ['#dfbb91', '#c82d25', '#31835b', '#347fca', '#272725', '#f0eeea'];
const kinds = ['Große Figur', 'Kleine Figur', 'Zylinderfigur', 'Zylinderfigur klein', 'Baustein', 'Kegel'];
type Connection = { id: number; from: number; to: number };
type SavedData = { figures?: unknown; connections?: unknown; title?: unknown; notes?: unknown; split?: unknown };

function sanitizeFigures(list: unknown): Figure[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((figure: Figure) => {
    const x = Number(figure?.x), y = Number(figure?.y), id = Number(figure?.id);
    if (![x, y, id].every(Number.isFinite) || ![...kinds, 'Stab'].includes(figure?.kind)) return [];
    return [{
      ...figure, id,
      x: Math.min(91, Math.max(9, x)), y: Math.min(84, Math.max(13, y)),
      name: typeof figure.name === 'string' && figure.name ? figure.name : 'Person',
      color: colors.includes(figure.color) ? figure.color : colors[0],
      angle: Number.isFinite(Number(figure.angle)) ? normalizeAngle(Number(figure.angle)) : 0,
    }];
  }).map((figure: Figure) => figure.kind === 'Stab' ? { ...figure, kind: 'Zylinderfigur klein' } : figure);
}

function sanitizeConnections(list: unknown, figureIds: Set<number>): Connection[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list.flatMap((c: Connection) => {
    const id = Number(c?.id), from = Number(c?.from), to = Number(c?.to);
    if (![id, from, to].every(Number.isFinite) || from === to || !figureIds.has(from) || !figureIds.has(to)) return [];
    const key = `${Math.min(from, to)}-${Math.max(from, to)}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ id, from, to }];
  });
}

function threadPath(a: Figure, b: Figure) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const sag = Math.min(9, len * .14);
  const cx = (a.x + b.x) / 2 - (dy / len) * sag;
  const cy = (a.y + b.y) / 2 + (dx / len) * sag;
  return { d: `M${a.x} ${a.y}Q${cx} ${cy} ${b.x} ${b.y}`, cx, cy };
}
const button = 'min-h-11 cursor-pointer rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#67785d]';

function Icon({ name, className = '' }: { name: string; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    plus: <path d="M12 5v14M5 12h14" />, chevron: <path d="m9 5 7 7-7 7" />,
    undo: <><path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 0 14" /></>,
    redo: <><path d="m16 4 5 5-5 5m5-5H11a7 7 0 0 0 0 14" /></>,
    save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z" /><path d="M7 3v6h10V3M7 21v-8h10v8" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
    rotate: <><path d="M20 10a8 8 0 1 0 0 6M20 3v7h-7" /></>,
    eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    leaf: <><path d="M20 3C9 2 3 6 4 13s13 11 16-10Z M4 21 15 9" /></>,
    move: <><path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3" /></>,
    thread: <><circle cx="5" cy="19" r="2" /><circle cx="19" cy="5" r="2" /><path d="M6.6 17.4C10 14 14 10 17.4 6.6" /></>,
    split: <path d="M12 3c-2.2 4.5 2.2 6.5 0 9s2.2 4.5 0 9" />,
    maximize: <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" />,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`h-5 w-5 shrink-0 ${className}`} aria-hidden="true">{paths[name] || paths.plus}</svg>;
}

function WoodenFigure({ color, kind, uid, angle = 0 }: { color: string; kind: string; uid: string; angle?: number }) {
  const small = kind === 'Kleine Figur' || kind === 'Zylinderfigur klein';
  const block = kind === 'Baustein';
  const cone = kind === 'Kegel';
  const cylinder = kind === 'Zylinderfigur' || kind === 'Zylinderfigur klein';
  const rod = kind === 'Stab';
  const natural = color === colors[0] || !colors.includes(color);
  const face = Math.sin(angle * Math.PI / 180) * 12;
  const faceVisible = Math.abs(angle) < 100;
  return <svg viewBox="0 0 100 140" className="h-full w-full overflow-visible" aria-hidden="true">
    <defs>
      <linearGradient id={`wood-${uid}`} x1="0%" x2="100%"><stop stopColor="#000" stopOpacity=".24" /><stop offset=".2" stopColor={color} /><stop offset=".4" stopColor={color} /><stop offset=".53" stopColor="#fff" stopOpacity=".3" /><stop offset=".72" stopColor={color} /><stop offset="1" stopColor="#000" stopOpacity=".28" /></linearGradient>
      <radialGradient id={`head-${uid}`} cx="35%" cy="25%" r="75%"><stop stopColor="#fff" stopOpacity=".48" /><stop offset=".36" stopColor={color} /><stop offset=".7" stopColor={color} /><stop offset="1" stopColor="#000" stopOpacity=".26" /></radialGradient>
      <filter id={`shadow-${uid}`} x="-100%" y="-50%" width="300%" height="250%"><feGaussianBlur stdDeviation="4" /></filter>
    </defs>
    <ellipse cx="60" cy="127" rx="23" ry="6" fill="#654a2f" opacity=".25" filter={`url(#shadow-${uid})`} />
    <g transform={small ? 'translate(16 44) scale(.68)' : undefined}>
      {block || rod ? <><path d={rod ? 'm44 27 12-3 7 5v94l-12 3-7-5Z' : 'm30 50 31-6 12 8v70l-31 6-12-8Z'} fill={color} /><path d={rod ? 'm44 27 12-3 7 5v94l-12 3-7-5Z' : 'm30 50 31-6 12 8v70l-31 6-12-8Z'} fill={`url(#wood-${uid})`} /><path d={rod ? 'M51 31v94M44 27l7 4 12-2' : 'M42 58v70M30 50l12 8 31-6'} fill="none" stroke="#fff" strokeOpacity=".3" /></> : <>
        <path d={cylinder ? 'M32 30h36v91c0 9-36 9-36 0Z' : cone ? 'M47 28Q50 22 53 28L69 119Q70 129 50 129Q30 129 31 119Z' : 'M40 39Q50 36 60 39C64 55 75 83 65 123Q50 130 35 123C25 83 36 55 40 39Z'} fill={color} />
        <path d={cylinder ? 'M32 30h36v91c0 9-36 9-36 0Z' : cone ? 'M47 28Q50 22 53 28L69 119Q70 129 50 129Q30 129 31 119Z' : 'M40 39Q50 36 60 39C64 55 75 83 65 123Q50 130 35 123C25 83 36 55 40 39Z'} fill={`url(#wood-${uid})`} stroke="#634323" strokeOpacity=".15" />
        {[39, 44, 51, 57, 62].map((x, i) => <path key={x} d={`M${x} 60Q${x - 5 + i} 89 ${x + 1} 121`} fill="none" stroke="#67411e" strokeOpacity={natural ? '.12' : '.035'} strokeWidth=".7" />)}
        {cylinder ? <><ellipse cx="50" cy="30" rx="18" ry="5" fill={color} /><ellipse cx="50" cy="30" rx="15" ry="3" fill="none" stroke="#997347" strokeOpacity=".2" /><path d="M32 57q18 5 36 0" fill="none" stroke="#785534" strokeWidth="1.1" strokeOpacity=".7" /></> : !cone && <><circle cx="50" cy="24" r="18" fill={color} /><circle cx="50" cy="24" r="18" fill={`url(#head-${uid})`} />{!natural && <ellipse cx="44" cy="15" rx="7" ry="3" fill="white" opacity=".16" transform="rotate(-25 44 15)" />}</>}
        {!cone && faceVisible && <g transform={`translate(${face} ${cylinder ? 15 : 0})`} fill={color === colors[4] ? '#e3ded3' : '#392b21'}><ellipse cx="44" cy="31" rx="1.35" ry="1.6" /><ellipse cx="56" cy="31" rx="1.35" ry="1.6" /></g>}
        <path d="M36 123q14 5 28 0" fill="none" stroke="#fff" strokeOpacity=".24" />
      </>}
    </g>
  </svg>;
}

function BoardTexture({ split }: { split: boolean }) {
  return <svg viewBox="0 0 740 740" className="pointer-events-none absolute inset-0 h-full w-full rounded-[inherit]" preserveAspectRatio="none" aria-hidden="true">
    <defs><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".008 .45" numOctaves="3" seed="8" /><feColorMatrix type="saturate" values="0" /><feComponentTransfer><feFuncA type="linear" slope=".11" /></feComponentTransfer><feBlend in="SourceGraphic" mode="multiply" /></filter><linearGradient id="board" x2="100%" y2="45%"><stop stopColor="#dfc29e" /><stop offset=".3" stopColor="#eddbbd" /><stop offset=".65" stopColor="#e9d2b2" /><stop offset="1" stopColor="#dfc19d" /></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#board)" filter="url(#grain)" />
    {Array.from({ length: 24 }, (_, i) => <path key={i} d={`M-10 ${i * 31} Q180 ${i * 31 - 24} 350 ${i * 31 + 5} T850 ${i * 31 - 10}`} stroke="#8b5b2d" strokeOpacity=".055" fill="none" />)}
    <rect x="23" y="23" width="694" height="694" rx="1" fill="none" stroke="#ac875d" strokeOpacity=".38" strokeWidth="5" />
    <rect x="27" y="27" width="686" height="686" rx="1" fill="none" stroke="#fff" strokeOpacity=".3" />
    {split ? <>
      <path d="M371 0C451 95 287 155 371 246S455 397 371 480S290 630 371 740" fill="none" stroke="#d9c2a0" strokeWidth="30" />
      <path d="M371 0C451 95 287 155 371 246S455 397 371 480S290 630 371 740" fill="none" stroke="#f2e2c2" strokeWidth="22" />
      <path d="M371 0C451 95 287 155 371 246S455 397 371 480S290 630 371 740" fill="none" stroke="#9a7952" strokeOpacity=".4" strokeWidth="1.5" transform="translate(-15 0)" />
      <path d="M371 0C451 95 287 155 371 246S455 397 371 480S290 630 371 740" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.5" transform="translate(16 0)" />
    </> : <>
      <path d="M370 0C450 95 286 155 370 246S454 397 370 480S289 630 370 740" fill="none" stroke="#92704c" strokeOpacity=".35" strokeWidth="5" />
      <path d="M372 0C452 95 288 155 372 246S456 397 372 480S291 630 372 740" fill="none" stroke="#fff8ed" strokeWidth="2.5" />
    </>}
  </svg>;
}

function paintBoardTexture(ctx: CanvasRenderingContext2D, split: boolean) {
  const base = ctx.createLinearGradient(0, 0, 1024, 1024);
  base.addColorStop(0, '#ddbf99'); base.addColorStop(.45, '#ead0ac'); base.addColorStop(1, '#dfc29e');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2800; i++) {
    const y = (i * 13.71) % 1050 - 13;
    const wave = Math.sin(i * .63) * 12;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,239,211,.14)' : `rgba(123,79,36,${.018 + (i % 5) * .008})`;
    ctx.lineWidth = i % 9 === 0 ? 1.5 : .45;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(300, y + wave, 650, y - wave, 1024, y + 3); ctx.stroke();
  }
  ctx.strokeStyle = '#bd9c76'; ctx.lineWidth = 5; ctx.strokeRect(30, 30, 964, 964);
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(512, 0);
  ctx.bezierCurveTo(620, 140, 400, 210, 512, 340); ctx.bezierCurveTo(625, 470, 620, 550, 512, 660);
  ctx.bezierCurveTo(400, 770, 405, 890, 512, 1024); ctx.stroke();
  if (split) {
    ctx.strokeStyle = '#d9c2a0'; ctx.lineWidth = 40; ctx.stroke();
    ctx.strokeStyle = '#f2e2c2'; ctx.lineWidth = 30; ctx.stroke();
    ctx.globalAlpha = .4; ctx.strokeStyle = '#9a7952'; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
  }
}

type ViewMode = '2d' | '3d' | 'first';
function TopFigure({ figure }: { figure: Figure }) {
  const square = figure.kind === 'Baustein' || figure.kind === 'Stab';
  const cylinder = figure.kind === 'Zylinderfigur' || figure.kind === 'Zylinderfigur klein';
  const size = isSmallFigure(figure) ? 16 : 23;
  return <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
    <defs>
      <radialGradient id={`top-${figure.id}`} cx="35%" cy="30%"><stop stopColor="#ffffff" stopOpacity=".45" /><stop offset=".55" stopColor={figure.color} /><stop offset="1" stopColor="#000" stopOpacity=".2" /></radialGradient>
      <linearGradient id={`flat-${figure.id}`} x1="0%" y1="0%" x2="100%" y2="100%"><stop stopColor="#fff" stopOpacity=".18" /><stop offset=".6" stopColor={figure.color} /><stop offset="1" stopColor="#000" stopOpacity=".06" /></linearGradient>
    </defs>
    <g transform={`rotate(${hasFacing(figure) ? figure.angle : 0} 40 40)`}>
      {square ? <><rect x="21" y="21" width="38" height={figure.kind === 'Stab' ? 16 : 38} rx="2" fill={figure.color} /><rect x="21" y="21" width="38" height={figure.kind === 'Stab' ? 16 : 38} rx="2" fill={`url(#top-${figure.id})`} /></> : <>
        <circle cx="40" cy="40" r={size} fill={figure.color} />
        <circle cx="40" cy="40" r={size} fill={`url(#${cylinder ? 'flat' : 'top'}-${figure.id})`} />
        {cylinder && <>
          <circle cx="40" cy="40" r={size - .7} fill="none" stroke="#705336" strokeOpacity=".6" strokeWidth="1.2" />
          <circle cx="40" cy="40" r={size - 3} fill="none" stroke="#fff5e3" strokeOpacity=".65" strokeWidth="1" />
          {[-7, 0, 7].map(offset => <path key={offset} d={`M${24 + Math.abs(offset) * .25} ${43 + offset}h${32 - Math.abs(offset) * .5}`} stroke="#6a4d30" strokeOpacity=".12" strokeWidth=".65" />)}
        </>}
      </>}
      {hasFacing(figure) && [-1, 1].map(side => <g key={side}>
        <ellipse cx={40 + side * size * .34} cy={40 - size * .62} rx={size * .2} ry={size * .23} fill="#fffaf0" stroke="#514332" strokeWidth=".6" />
        <circle cx={40 + side * size * .34} cy={40 - size * .71} r={size * .105} fill="#2e2a22" />
      </g>)}
    </g>
  </svg>;
}

function SpatialBoard({ figures, connections, selected, mode, labels, split, onSelect }: {
  figures: Figure[]; connections: Connection[]; selected: number | null; mode: '3d' | 'first'; labels: boolean; split: boolean; onSelect: (id: number | null) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ figures, selected, labels, onSelect });
  live.current = { figures, selected, labels, onSelect };
  const sceneObjects = useRef<THREE.Group | null>(null);
  const boardTexture = useRef<{ ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture } | null>(null);
  const orbit = useRef({ position: new THREE.Vector3(7, 9, 12), target: new THREE.Vector3() });
  const look = useRef({ yaw: 0, pitch: 0 });
  const reset = useRef<() => void>(() => {});
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { setError(true); return; }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f0f0e8');
    const camera = new THREE.PerspectiveCamera(mode === 'first' ? 75 : 42, 1, .025, 150);
    camera.position.copy(orbit.current.position);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, .04);
    scene.environment = environment.texture;
    scene.environmentIntensity = .45;
    room.dispose(); pmrem.dispose();
    el.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(orbit.current.target);
    controls.enabled = mode === '3d';
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 5; controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 - .04;
    controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: null };
    controls.touches = { ONE: null, TWO: null };
    const light = new THREE.DirectionalLight('#fff1db', 2.6);
    light.position.set(-3.5, 9, 4.5); light.castShadow = true;
    const shadowSize = Math.min(4096, renderer.capabilities.maxTextureSize);
    light.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(light.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .5, far: 25 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -.000015;
    light.shadow.normalBias = .001;
    light.shadow.radius = 2;
    const fill = new THREE.DirectionalLight('#dce7ff', .55); fill.position.set(5, 6, -5);
    scene.add(light, fill, new THREE.HemisphereLight('#fffaf1', '#b6a28a', .65));
    const textureCanvas = document.createElement('canvas');
    textureCanvas.width = textureCanvas.height = 1024;
    const ctx = textureCanvas.getContext('2d')!;
    paintBoardTexture(ctx, split);
    const texture = new THREE.CanvasTexture(textureCanvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    boardTexture.current = { ctx, texture };
    const wood = new THREE.MeshPhysicalMaterial({ map: texture, bumpMap: texture, bumpScale: .008, roughness: .5, clearcoat: .16, clearcoatRoughness: .48 });
    const boardMesh = new THREE.Mesh(new RoundedBoxGeometry(10, .18, 10, 3, .025), wood);
    boardMesh.position.y = -.09; boardMesh.receiveShadow = true; boardMesh.castShadow = true; scene.add(boardMesh);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#eeeee6', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.22; floor.receiveShadow = true; scene.add(floor);
    const group = new THREE.Group(); scene.add(group); sceneObjects.current = group;
    const resize = () => { const { width, height } = el.getBoundingClientRect(); renderer.setSize(width, height); camera.aspect = width / Math.max(1, height); camera.updateProjectionMatrix(); };
    const observer = new ResizeObserver(resize); observer.observe(el); resize();
    let down = { x: 0, y: 0 }; let pressed = false;
    let boardGrab: null | { x: number; y: number; theta: number; phi: number; radius: number } = null;
    const rayToBoard = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1), camera);
      return ray.intersectObject(boardMesh, false).length > 0;
    };
    const pointerDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY }; pressed = true;
      if (mode === 'first') renderer.domElement.setPointerCapture(e.pointerId);
      if (mode === '3d' && rayToBoard(e.clientX, e.clientY)) {
        const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
        boardGrab = { x: e.clientX, y: e.clientY, theta: spherical.theta, phi: spherical.phi, radius: spherical.radius };
        renderer.domElement.setPointerCapture(e.pointerId);
        renderer.domElement.style.cursor = 'grabbing';
      }
    };
    const pointerMove = (e: PointerEvent) => {
      if (!pressed) return;
      if (mode === 'first') {
        look.current.yaw -= e.movementX * .006;
        look.current.pitch = Math.max(-1, Math.min(1, look.current.pitch - e.movementY * .005));
      } else if (boardGrab) {
        const theta = boardGrab.theta - (e.clientX - boardGrab.x) * .009;
        const phi = Math.max(.12, Math.min(Math.PI / 2 - .04, boardGrab.phi - (e.clientY - boardGrab.y) * .007));
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(boardGrab.radius, phi, theta)));
        camera.lookAt(controls.target);
        controls.update();
      }
    };
    const pointerUp = (e: PointerEvent) => {
      pressed = false;
      boardGrab = null;
      renderer.domElement.style.cursor = '';
      if (mode === 'first' || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const r = el.getBoundingClientRect(); const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
      const hit = ray.intersectObjects(group.children, true).find(h => h.object.userData.figureId !== undefined);
      live.current.onSelect(hit ? hit.object.userData.figureId : null);
    };
    const key = (e: KeyboardEvent) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Escape') { reset.current(); return; }
      if (mode === 'first') {
        look.current.yaw += e.key === 'ArrowLeft' ? .15 : e.key === 'ArrowRight' ? -.15 : 0;
        look.current.pitch = Math.max(-1, Math.min(1, look.current.pitch + (e.key === 'ArrowUp' ? .1 : e.key === 'ArrowDown' ? -.1 : 0)));
      } else {
        const offset = camera.position.clone().sub(controls.target); const s = new THREE.Spherical().setFromVector3(offset);
        s.theta += e.key === 'ArrowLeft' ? .12 : e.key === 'ArrowRight' ? -.12 : 0;
        s.phi = Math.max(.1, Math.min(Math.PI / 2 - .05, s.phi + (e.key === 'ArrowDown' ? .1 : e.key === 'ArrowUp' ? -.1 : 0)));
        s.radius = Math.max(5, Math.min(30, s.radius * (e.key === '+' ? .9 : e.key === '-' ? 1.1 : 1)));
        camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
      }
    };
    reset.current = () => { look.current = { yaw: 0, pitch: 0 }; camera.position.set(7, 9, 12); controls.target.set(0, 0, 0); controls.update(); };
    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', pointerDown); canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp); canvas.addEventListener('pointercancel', () => { pressed = false; boardGrab = null; canvas.style.cursor = ''; });
    el.addEventListener('keydown', key);
    renderer.setAnimationLoop(() => {
      if (mode === 'first') {
        const f = live.current.figures.find(item => item.id === live.current.selected);
        if (f) {
          const height = isSmallFigure(f) ? .78 : f.kind === 'Kegel' ? .9 : 1.18;
          const yaw = THREE.MathUtils.degToRad(f.angle) + look.current.yaw;
          camera.position.set((f.x - 50) / 10, height, (f.y - 50) / 10);
          camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(look.current.pitch), Math.sin(look.current.pitch), -Math.cos(yaw) * Math.cos(look.current.pitch))));
        }
      } else { controls.update(); orbit.current = { position: camera.position.clone(), target: controls.target.clone() }; }
      renderer.render(scene, camera);
    });
    return () => {
      observer.disconnect(); renderer.setAnimationLoop(null); controls.dispose(); el.removeEventListener('keydown', key);
      scene.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) { if (o instanceof THREE.Mesh) o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); }); } });
      environment.dispose(); renderer.dispose(); canvas.remove(); sceneObjects.current = null; boardTexture.current = null;
    };
  }, [mode]);
  useEffect(() => {
    const t = boardTexture.current;
    if (!t) return;
    paintBoardTexture(t.ctx, split);
    t.texture.needsUpdate = true;
  }, [split]);
  useEffect(() => {
    const group = sceneObjects.current; if (!group) return;
    group.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) { if (o instanceof THREE.Mesh) o.geometry.dispose(); const material = o.material as THREE.MeshStandardMaterial; material.map?.dispose(); material.dispose(); } });
    group.clear(); look.current = { yaw: 0, pitch: 0 };
    figures.forEach(f => {
      if (mode === 'first' && f.id === selected) return;
      const person = new THREE.Group(); person.position.set((f.x - 50) / 10, 0, (f.y - 50) / 10);
      person.rotation.y = hasFacing(f) ? -THREE.MathUtils.degToRad(f.angle) : 0;
      const natural = f.color === colors[0];
      const surface = document.createElement('canvas'); surface.width = 256; surface.height = 512;
      const grain = surface.getContext('2d')!;
      grain.fillStyle = natural ? '#f7e5cd' : '#ffffff'; grain.fillRect(0, 0, 256, 512);
      for (let i = 0; i < 420; i++) {
        const x = (i * 17.731) % 256;
        grain.strokeStyle = `rgba(110,72,34,${natural ? .035 + (i % 6) * .012 : .012})`;
        grain.lineWidth = i % 7 === 0 ? 1 : .4;
        grain.beginPath(); grain.moveTo(x, 0);
        grain.bezierCurveTo(x + Math.sin(i) * 7, 170, x - Math.sin(i) * 9, 340, x + 1, 512); grain.stroke();
      }
      const grainMap = new THREE.CanvasTexture(surface); grainMap.colorSpace = THREE.SRGBColorSpace; grainMap.anisotropy = 8;
      const material = new THREE.MeshPhysicalMaterial({ color: f.color, map: grainMap, bumpMap: grainMap, bumpScale: natural ? .004 : .001, roughness: natural ? .43 : .28, clearcoat: natural ? .22 : .65, clearcoatRoughness: natural ? .4 : .25, envMapIntensity: .75 });
      const add = (geometry: THREE.BufferGeometry, y: number, mat: THREE.MeshStandardMaterial = material) => { const mesh = new THREE.Mesh(geometry, mat); mesh.position.y = y; mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.figureId = f.id; person.add(mesh); return mesh; };
      const cylinder = f.kind === 'Zylinderfigur' || f.kind === 'Zylinderfigur klein';
      if (f.kind === 'Baustein' || f.kind === 'Stab') add(new RoundedBoxGeometry(f.kind === 'Stab' ? .15 : .4, .95, .25, 3, .012), .475);
      else if (f.kind === 'Kegel') add(new THREE.CylinderGeometry(.04, .23, 1.05, 40), .525);
      else {
        if (cylinder) {
          const profile = [[0, 0], [.182, 0], [.198, .008], [.2, .025], [.2, .93], [.195, .946], [.18, .95], [0, .95]].map(([x, y]) => new THREE.Vector2(x, y));
          add(new THREE.LatheGeometry(profile, 64), 0);
          add(new THREE.CylinderGeometry(.2, .2, .32, 64), 1.112);
        }
        else {
          const profile = [[0, 0], [.15, 0], [.17, .004], [.177, .02], [.19, .09], [.21, .2], [.225, .32], [.23, .4], [.222, .5], [.20, .6], [.17, .7], [.13, .84], [.1, .96], [.1, 1]].map(([x, y]) => new THREE.Vector2(x, y));
          add(new THREE.LatheGeometry(profile, 80), 0); add(new THREE.SphereGeometry(.23, 64, 40), 1.18);
        }
        for (const x of [-.075, .075]) { const eye = add(new THREE.SphereGeometry(.018, 12, 10), 1.17, new THREE.MeshStandardMaterial({ color: f.color === colors[4] ? '#dedbd3' : '#30231a' })); eye.position.x = x; eye.position.z = cylinder ? -.19 : -.216; }
      }
      if (isSmallFigure(f)) person.scale.setScalar(.65);
      group.add(person);
      // A centered contact shadow closes the tiny shadow-map gap at the foot.
      const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
      const shadowCtx = shadowCanvas.getContext('2d')!;
      const gradient = shadowCtx.createRadialGradient(64, 64, 16, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(43,27,12,.52)'); gradient.addColorStop(.45, 'rgba(43,27,12,.32)');
      gradient.addColorStop(.7, 'rgba(43,27,12,.1)'); gradient.addColorStop(1, 'rgba(43,27,12,0)');
      shadowCtx.fillStyle = gradient; shadowCtx.fillRect(0, 0, 128, 128);
      const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      const footprint = isSmallFigure(f) ? .38 : f.kind === 'Kegel' ? .6 : .52;
      contact.scale.set(f.kind === 'Stab' ? .29 : footprint, f.kind === 'Baustein' ? .4 : footprint, 1);
      contact.rotation.set(-Math.PI / 2, 0, hasFacing(f) ? -THREE.MathUtils.degToRad(f.angle) : 0);
      contact.position.set(person.position.x, .001, person.position.z); group.add(contact);
      if (selected === f.id) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .33, 64), new THREE.MeshBasicMaterial({ color: '#627651', side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(person.position.x, .012, person.position.z); group.add(ring);
      }
      if (labels) {
        const c = document.createElement('canvas'); c.width = 512; c.height = 96; const ctx = c.getContext('2d')!;
        ctx.fillStyle = selected === f.id ? '#536344' : '#faf8f0'; ctx.fillRect(0, 0, 512, 96);
        ctx.fillStyle = selected === f.id ? '#fff' : '#3b3d32'; ctx.font = '40px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.name.slice(0, 24), 256, 63, 480);
        const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
        sprite.position.set(person.position.x, isSmallFigure(f) ? 1.12 : 1.7, person.position.z); sprite.scale.set(1.35, .25, 1); group.add(sprite);
      }
    });
    connections.forEach(c => {
      if (mode === 'first' && (c.from === selected || c.to === selected)) return;
      const a = figures.find(f => f.id === c.from), b = figures.find(f => f.id === c.to);
      if (!a || !b) return;
      const p1 = new THREE.Vector3((a.x - 50) / 10, .012, (a.y - 50) / 10);
      const p2 = new THREE.Vector3((b.x - 50) / 10, .012, (b.y - 50) / 10);
      const dir = p2.clone().sub(p1);
      if (dir.lengthSq() < 1e-6) return;
      const mid = p1.clone().add(p2).multiplyScalar(.5).add(new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(Math.min(.6, dir.length() * .12)));
      mid.y = .014;
      group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p1, mid, p2), 24, .012, 8), new THREE.MeshStandardMaterial({ color: '#8a755c', roughness: .85 })));
    });
  }, [figures, selected, labels, mode, connections]);
  return <div className="relative aspect-square overflow-hidden rounded-xl border border-[#dce0d2] bg-[#eeeee6]">
    <div ref={host} tabIndex={0} aria-label={mode === 'first' ? 'Ich-Perspektive. Ziehen oder Pfeiltasten zum Umsehen.' : '3D-Brett. Das Brett direkt greifen und ziehen, um es um seine Mitte zu drehen. Das Mausrad zoomt.'} className="h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#637354]" />
    <button onClick={() => reset.current()} className={`${button} absolute left-1/2 top-3 -translate-x-1/2 flex items-center gap-2 border border-[#dcdfd3] bg-[#fcfcf8] px-3 text-sm shadow-sm`}><Icon name="rotate" /> Ansicht zurücksetzen</button>
    {mode === 'first' && <div className="pointer-events-none absolute bottom-4 left-4 right-4 rounded-lg bg-[#fcfcf8] px-4 py-3 text-sm shadow-sm">Mit den Augen von <strong>{figures.find(f => f.id === selected)?.name}</strong> · Ziehen zum Umsehen</div>}
    {error && <p role="alert" className="absolute inset-0 flex items-center justify-center bg-[#fcfcf8] p-8 text-sm">3D benötigt WebGL. Bitte aktiviere die Hardwarebeschleunigung deines Browsers oder nutze die 2D-Ansicht.</p>}
  </div>;
}

export default function App() {
  const [saved] = useState<SavedData | null>(() => {
    try {
      if (!sessionStorage.getItem('systembrett-live')) return null;
      const raw = localStorage.getItem('systembrett');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [newSession] = useState(() => { try { return !sessionStorage.getItem('systembrett-live'); } catch { return true; } });
  const [figures, setFigures] = useState<Figure[]>(() => saved ? sanitizeFigures(saved.figures) : []);
  const [selected, setSelected] = useState<number | null>(null);
  const [connections, setConnections] = useState<Connection[]>(() => saved ? sanitizeConnections(saved.connections, new Set(figures.map(f => f.id))) : []);
  const [title, setTitle] = useState(() => typeof saved?.title === 'string' && saved.title ? saved.title : 'Meine erste Aufstellung');
  const [notes, setNotes] = useState(() => typeof saved?.notes === 'string' ? saved.notes : '');
  const [labels, setLabels] = useState(true);
  const [split, setSplit] = useState(() => saved?.split === true);
  const [connectMode, setConnectMode] = useState(false);
  const [pendingFrom, setPendingFrom] = useState<number | null>(null);
  const [history, setHistory] = useState<{ figures: Figure[]; connections: Connection[] }[]>([]);
  const [future, setFuture] = useState<{ figures: Figure[]; connections: Connection[] }[]>([]);
  const [notice, setNotice] = useState('');
  const [help, setHelp] = useState(false);
  const [view, setView] = useState<ViewMode>('2d');
  const [full, setFull] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; moved: boolean } | null>(null);
  const rotating = useRef<{ moved: boolean } | null>(null);
  const nextId = useRef(1);
  const nextConnectionId = useRef(1);
  const nameEdit = useRef(false);
  const noticeTimer = useRef<number | undefined>(undefined);
  const active = figures.find(f => f.id === selected);
  useEffect(() => {
    try { sessionStorage.setItem('systembrett-live', '1'); } catch {}
    nextId.current = Math.max(1, ...figures.map(f => f.id + 1));
  }, []);
  useEffect(() => { if (view === 'first' && !hasFacing(active)) setView('3d'); }, [view, active]);
  useEffect(() => {
    if (newSession && !figures.length && !connections.length) return;
    const timer = window.setTimeout(() => {
      try { localStorage.setItem('systembrett', JSON.stringify({ figures, connections, title, notes, split })); } catch {}
    }, 400);
    return () => window.clearTimeout(timer);
  }, [figures, connections, title, notes, split, newSession]);
  useEffect(() => {
    const onChange = () => { setFull(!!document.fullscreenElement); if (!document.fullscreenElement) setFocusMode(false); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  function rotateToPointer(clientX: number, clientY: number) {
    if (!board.current || !active || !hasFacing(active)) return;
    const rect = board.current.getBoundingClientRect();
    const centerX = rect.left + board.current.clientLeft + board.current.clientWidth * active.x / 100;
    const centerY = rect.top + board.current.clientTop + board.current.clientHeight * active.y / 100;
    if (Math.hypot(clientX - centerX, clientY - centerY) < 8) return;
    update({ angle: normalizeAngle(Math.round(Math.atan2(clientX - centerX, centerY - clientY) * 180 / Math.PI)) });
  }
  function flash(text: string) {
    setNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 4000);
  }
  function snapshot() { setHistory(h => [...h, { figures, connections }]); setFuture([]); }
  function update(patch: Partial<Figure>) { setFigures(fs => fs.map(f => f.id === selected ? { ...f, ...patch } : f)); }
  function add(kind: string, at?: { x: number; y: number }) {
    snapshot();
    const id = nextId.current++;
    setFigures(fs => [...fs, { id, kind, name: kind === 'Baustein' ? 'Thema' : `Person ${fs.length + 1}`, color: colors[0], x: at ? at.x : 45 + Math.random() * 15, y: at ? at.y : 40 + Math.random() * 15, angle: 0 }]);
    setSelected(id);
  }
  function handleConnectTap(id: number | null) {
    if (id === null) { setPendingFrom(null); return; }
    if (pendingFrom === null) { setPendingFrom(id); setSelected(id); return; }
    if (pendingFrom === id) { setPendingFrom(null); return; }
    snapshot();
    setConnections(cs => [...cs, { id: nextConnectionId.current++, from: pendingFrom, to: id }]);
    setPendingFrom(null);
  }
  function removeConnection(id: number) {
    snapshot();
    setConnections(cs => cs.filter(c => c.id !== id));
  }
  function toggleFocus() {
    if (full || focusMode) {
      setFocusMode(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      return;
    }
    const el = stage.current;
    if (el && el.requestFullscreen) el.requestFullscreen().catch(() => setFocusMode(true));
    else setFocusMode(true);
  }
  function undo() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setFuture(f => [...f, { figures, connections }]);
    setFigures(prev.figures); setConnections(prev.connections); setHistory(h => h.slice(0, -1));
  }
  function redo() {
    if (!future.length) return;
    const next = future[future.length - 1];
    setHistory(h => [...h, { figures, connections }]);
    setFigures(next.figures); setConnections(next.connections); setFuture(f => f.slice(0, -1));
  }
  function save() {
    try { localStorage.setItem('systembrett', JSON.stringify({ figures, connections, title, notes, split })); flash('Aufstellung auf diesem Gerät gespeichert.'); }
    catch { flash('Speichern ist in diesem Browser nicht möglich. Bitte exportieren.'); }
  }
  function load() {
    try {
      const raw = localStorage.getItem('systembrett');
      if (!raw) return flash('Noch keine lokale Aufstellung gespeichert.');
      const data: SavedData = JSON.parse(raw);
      if (!Array.isArray(data.figures)) throw new Error();
      const clean = sanitizeFigures(data.figures);
      nextId.current = Math.max(nextId.current, ...clean.map(f => f.id), 0) + 1;
      snapshot();
      setFigures(clean);
      setConnections(sanitizeConnections(data.connections, new Set(clean.map(f => f.id))));
      setTitle(typeof data.title === 'string' && data.title ? data.title : 'Meine erste Aufstellung');
      setNotes(typeof data.notes === 'string' ? data.notes : '');
      setSplit(data.split === true);
      setSelected(null);
      flash('Lokale Aufstellung geöffnet.');
    } catch { flash('Die Aufstellung konnte nicht geöffnet werden.'); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ title, figures, connections, notes, split }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'meine-aufstellung.json'; a.click(); URL.revokeObjectURL(url); flash('Aufstellung als JSON exportiert.');
  }
  return <div className="min-h-screen overflow-x-hidden bg-[#f7f7f2] font-sans text-[#353a31]">
    <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-[#e1e3d9] bg-[#fcfcf8] px-5 py-4 lg:px-8">
      <a href="#" className="flex items-center gap-3" aria-label="Systembrett Startseite"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9eddf] text-[#596b4d]"><Icon name="leaf" /></span><span className="font-serif text-2xl tracking-tight">systembrett<span className="text-[#738165]">.</span></span></a>
      <div className="hidden items-center gap-2 text-sm text-[#686d61] md:flex"><span className="h-1.5 w-1.5 rounded-full bg-[#7c8e68]" /> Raum für neue Perspektiven</div>
      <button onClick={() => setHelp(!help)} aria-expanded={help} className={`${button} flex items-center gap-2 px-3 text-sm hover:bg-[#eef0e8]`}><Icon name="help" /> So funktioniert’s</button>
    </header>

    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e1e3d9] bg-[#fcfcf8] px-5 py-5 lg:px-8">
      <div><div className="mb-1 flex items-center gap-2 text-xs text-[#73766b]"><span>Mein Raum</span><Icon name="chevron" className="!h-3 !w-3" /><span>Aufstellung</span></div><input aria-label="Titel der Aufstellung" value={title} onChange={e => setTitle(e.target.value)} className="min-h-11 w-64 rounded-md bg-transparent font-serif text-[25px] outline-none focus-visible:ring-2 focus-visible:ring-[#67785d] md:w-96" /></div>
      <div className="flex items-center gap-2"><button onClick={load} className={`${button} px-3 text-sm hover:bg-[#eef0e8]`}>Öffnen</button><button onClick={download} className={`${button} flex items-center gap-2 border border-[#dedfd5] px-4 text-sm hover:bg-[#eef0e8]`}><Icon name="download" /><span className="hidden sm:inline">Exportieren</span></button><button onClick={save} className={`${button} flex items-center gap-2 bg-[#637354] px-5 text-sm font-medium text-white hover:bg-[#4e6040]`}><Icon name="save" /> Speichern</button></div>
    </div>

    {help && <section className="flex items-start justify-between gap-4 border-b border-[#dce2d2] bg-[#edf0e5] px-8 py-5 text-sm leading-6"><p><strong>Dein Raum, dein Tempo.</strong> Wähle links eine Figur. Ziehe sie an den gewünschten Ort oder ziehe sie direkt aus der Palette aufs Brett. Mit „Fäden“ verbindest du zwei Figuren miteinander, mit „Teilen“ öffnest du das Brett entlang der Mittellinie, mit „Fokus“ wechselst du in den Vollbildmodus. Rechts kannst du Namen, Farbe und Blickrichtung ändern. Die Aufstellung wird automatisch in diesem Browser gespeichert: Beim Neuladen ist sie noch da, bei einem neuen Start beginnt das Brett leer.</p><button aria-label="Hilfe schließen" onClick={() => setHelp(false)} className={`${button} px-3`}><Icon name="close" /></button></section>}

    <main className="grid min-h-[calc(100vh-190px)] grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_264px] xl:grid-cols-[240px_minmax(0,1fr)_280px]">
      <aside className="border-b border-[#e1e3d9] bg-[#fcfcf8] p-5 lg:border-r lg:border-b-0 lg:p-6">
        <h2 className="text-sm font-semibold">Deine Figuren</h2><p className="mt-2 text-sm leading-6 text-[#6d7266]">Jede Figur hat ihren Platz.</p>
        <div className="mt-5 grid grid-cols-4 gap-3 lg:grid-cols-2">
          {kinds.map((kind, i) => <button key={kind} onClick={() => add(kind)} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', kind); e.dataTransfer.effectAllowed = 'copy'; }} className={`${button} group relative flex min-w-0 flex-col items-center rounded-xl border border-[#e5e5db] bg-[#f7f6ef] px-1 pb-3 pt-2 hover:border-[#99a18b] hover:bg-[#f0f0e5]`}><span className="h-20 w-16"><WoodenFigure kind={kind} color={colors[0]} uid={`palette-${i}`} /></span><span className="text-center text-xs font-medium leading-4">{kind}</span><span className="absolute right-1 top-1 text-[#6b775f]"><Icon name="plus" className="!h-3.5 !w-3.5" /></span></button>)}
        </div>
        <p className="mt-4 text-center text-xs leading-5 text-[#73766b]">Zum Hinzufügen anklicken · oder aufs Brett ziehen</p>
        <div className="mt-7 border-t border-[#e6e6dd] pt-6"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Auf dem Brett</h2><span className="rounded-md bg-[#eeefe7] px-2 py-1 text-xs">{figures.length}</span></div>
          <div className="mt-3 flex flex-wrap gap-1 lg:block">{figures.map(f => <button key={f.id} onClick={() => (connectMode ? handleConnectTap(f.id) : setSelected(f.id))} className={`${button} my-1 flex w-full items-center gap-3 px-3 text-left text-sm ${selected === f.id || pendingFrom === f.id ? 'bg-[#eceedf] text-[#4e6040]' : 'hover:bg-[#f0f1e9]'}`}><span className="h-3 w-3 rounded-full border border-black/10" style={{ background: f.color }} /><span className="min-w-0 flex-1 truncate">{f.name}</span>{selected === f.id && <span className="h-1.5 w-1.5 rounded-full bg-[#6e805e]" />}</button>)}</div>
          {!figures.length && <p className="mt-4 text-sm text-[#6d7266]">Dein Brett ist noch leer.</p>}
        </div>
        <div className="mt-8 hidden rounded-xl bg-[#f1f2e9] p-4 lg:block"><Icon name="leaf" className="mb-3 text-[#718060]" /><p className="font-serif text-lg leading-6">Manchmal hilft ein Blick von außen.</p><p className="mt-2 text-xs leading-5 text-[#6d7266]">Hier gibt es kein Richtig oder Falsch. Nur neue Perspektiven.</p></div>
      </aside>

      <section ref={stage} className={`min-w-0 px-4 pb-6 pt-4 md:px-7 xl:px-10 ${(full || focusMode) ? 'fixed inset-0 z-[90] overflow-y-auto bg-[#f7f7f2]' : ''}`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Brettansicht" className="flex rounded-xl border border-[#e0e3d6] bg-[#eceee4] p-1">
            {([['2d', '2D · Draufsicht'], ['3d', '3D · Perspektive'], ['first', 'Ich-Perspektive']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={view === id} disabled={id === 'first' && !hasFacing(active)} title={id === 'first' && !hasFacing(active) ? 'Wähle eine Figur mit Augen aus.' : undefined} onClick={() => setView(id)} className={`${button} px-3 text-sm ${view === id ? 'bg-[#fcfcf8] font-medium shadow-sm' : 'text-[#626a57] hover:bg-[#f4f5ed]'} disabled:cursor-not-allowed disabled:text-[#73776a]`}>{label}</button>)}
          </div>
          <span className="text-xs text-[#626a57]">{view === 'first' && active ? `Standpunkt: ${active.name}` : 'Eine Aufstellung · drei Blickwinkel'}</span>
        </div>
        <div className="mb-4 flex items-center justify-between gap-2"><div className="flex items-center gap-1"><button onClick={undo} disabled={!history.length} aria-label="Rückgängig" className={`${button} px-3 enabled:hover:bg-[#e9ebdf] disabled:text-[#a0a495]`}><Icon name="undo" /></button><button onClick={redo} disabled={!future.length} aria-label="Wiederholen" className={`${button} px-3 enabled:hover:bg-[#e9ebdf] disabled:text-[#a0a495]`}><Icon name="redo" /></button><span className="mx-2 h-5 w-px bg-[#dddEd3]" /><button onClick={() => setLabels(!labels)} aria-pressed={labels} className={`${button} flex items-center gap-2 px-3 text-xs hover:bg-[#e9ebdf]`}><Icon name="eye" /><span className="hidden sm:inline">Beschriftung</span></button><button onClick={() => { setConnectMode(m => !m); setPendingFrom(null); }} aria-pressed={connectMode} title="Fäden verbinden: zwei Figuren anklicken" className={`${button} flex items-center gap-2 px-3 text-xs ${connectMode ? 'bg-[#eceedf] text-[#4e6040]' : 'hover:bg-[#e9ebdf]'}`}><Icon name="thread" /><span className="hidden sm:inline">Fäden</span></button><button onClick={() => setSplit(s => !s)} aria-pressed={split} title="Brett entlang der Mittellinie teilen" className={`${button} flex items-center gap-2 px-3 text-xs ${split ? 'bg-[#eceedf] text-[#4e6040]' : 'hover:bg-[#e9ebdf]'}`}><Icon name="split" /><span className="hidden sm:inline">Teilen</span></button><button onClick={toggleFocus} aria-pressed={full || focusMode} title="Fokusmodus (Vollbild)" className={`${button} flex items-center gap-2 px-3 text-xs hover:bg-[#e9ebdf]`}><Icon name="maximize" /><span className="hidden sm:inline">Fokus</span></button></div><span className="flex items-center gap-2 text-xs text-[#72776a]"><span className="h-1.5 w-1.5 rounded-full bg-[#8a977a]" /> Dein geschützter Raum</span></div>
        <div className={`mx-auto w-full ${(full || focusMode) ? 'max-w-[min(92vh,1100px)]' : 'max-w-[740px]'}`}>
          {view !== '2d' && (view !== 'first' || active) ? <SpatialBoard figures={figures} connections={connections} selected={selected} labels={labels} split={split} mode={view} onSelect={id => (connectMode ? handleConnectTap(id) : setSelected(id))} /> : <>
          <div ref={board} onPointerDown={e => { if (e.target === e.currentTarget) { setSelected(null); setPendingFrom(null); } }} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }} onDrop={e => { e.preventDefault(); const kind = e.dataTransfer.getData('text/plain'); if (!kinds.includes(kind) || !board.current) return; const r = board.current.getBoundingClientRect(); add(kind, { x: Math.max(9, Math.min(91, (e.clientX - r.left) / r.width * 100)), y: Math.max(13, Math.min(84, (e.clientY - r.top) / r.height * 100)) }); }} className="relative isolate aspect-square w-full touch-none rounded-[5px] border-[3px] border-[#cfb18b] bg-[#ead3b2] shadow-[0_20px_35px_-16px_#705b3b66,0_6px_0_#c5a780,0_8px_3px_#71512a33]">
            <BoardTexture split={split} />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full" style={{ pointerEvents: 'none' }}>
              {connections.map(c => {
                const a = figures.find(f => f.id === c.from), b = figures.find(f => f.id === c.to);
                if (!a || !b) return null;
                const { d, cx, cy } = threadPath(a, b);
                return <g key={c.id} style={{ pointerEvents: connectMode ? 'stroke' : 'none', cursor: connectMode ? 'pointer' : 'default' }} onClick={() => connectMode && removeConnection(c.id)}>
                  <path d={d} fill="none" stroke="transparent" strokeWidth="4" />
                  <path d={d} fill="none" stroke="#7d6a52" strokeOpacity=".75" strokeWidth=".7" strokeLinecap="round" />
                  <circle cx={a.x} cy={a.y} r="1.1" fill="#7d6a52" />
                  <circle cx={b.x} cy={b.y} r="1.1" fill="#7d6a52" />
                  {connectMode && <><circle cx={cx} cy={cy} r="2.4" fill="#faf6ec" stroke="#865c4e" strokeWidth=".5" /><path d={`M${cx - .8} ${cy - .8}l1.6 1.6m0 -1.6l-1.6 1.6`} stroke="#865c4e" strokeWidth=".5" strokeLinecap="round" /></>}
                </g>;
              })}
            </svg>
            {figures.map(f => <button key={f.id} aria-label={`${f.name}, ${f.kind}. Mit Pfeiltasten bewegen.`} aria-pressed={selected === f.id}
              onPointerDown={e => { e.stopPropagation(); if (connectMode) return; setSelected(f.id); drag.current = { id: f.id, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
              onClick={() => { if (connectMode) handleConnectTap(f.id); }}
              onPointerMove={e => { if (drag.current?.id !== f.id || !board.current) return; const r = board.current.getBoundingClientRect(); const x = Math.max(9, Math.min(91, (e.clientX - r.left) / r.width * 100)); const y = Math.max(13, Math.min(84, (e.clientY - r.top) / r.height * 100)); if (!drag.current.moved) { snapshot(); drag.current.moved = true; } setFigures(fs => fs.map(item => item.id === f.id ? { ...item, x, y } : item)); }}
              onPointerUp={() => { drag.current = null; }}
              onPointerCancel={() => { drag.current = null; }}
              onKeyDown={e => { const moves: Record<string, number[]> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }; if (moves[e.key]) { e.preventDefault(); snapshot(); update({ x: Math.max(9, Math.min(91, f.x + moves[e.key][0])), y: Math.max(13, Math.min(84, f.y + moves[e.key][1])) }); } }}
              className="absolute flex h-[13%] min-h-11 w-[13%] min-w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab flex-col items-center justify-center rounded-full outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#576b47]"
              style={{ left: `${f.x}%`, top: `${f.y}%`, zIndex: Math.round(f.y) }}>
              {selected === f.id && <span className="absolute inset-0 rounded-full border border-dashed border-[#596b48] bg-[#fff3]" />}
              <span className="relative h-full w-full"><TopFigure figure={f} /></span>
              {labels && <span className={`absolute -bottom-6 max-w-[130%] truncate whitespace-nowrap rounded-md px-3 py-1 text-xs shadow-sm ${selected === f.id ? 'bg-[#657453] text-white' : 'bg-[#faf6eccc] text-[#594a35]'}`}>{f.name}</span>}
            </button>)}
            {active && hasFacing(active) && <>
              <button role="slider" aria-label={`Blickrichtung von ${active.name}. Ziehen zum Drehen oder Pfeiltasten verwenden.`} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={active.angle} aria-valuetext={`${active.angle} Grad`}
                title="Ziehen zum Drehen · Pfeiltasten: 5° · Umschalt: 15°"
                onPointerDown={e => { e.stopPropagation(); rotating.current = { moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={e => { if (!rotating.current) return; if (!rotating.current.moved) { snapshot(); rotating.current.moved = true; } rotateToPointer(e.clientX, e.clientY); }}
                onPointerUp={() => { rotating.current = null; }}
                onPointerCancel={() => { rotating.current = null; }}
                onLostPointerCapture={() => { rotating.current = null; }}
                onKeyDown={e => {
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
                  e.preventDefault(); snapshot();
                  update({ angle: e.key === 'Home' ? 0 : normalizeAngle(active.angle + (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 15 : 5)) });
                }}
                className={`${button} group absolute z-[99] flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center !rounded-full bg-transparent text-[#566747] hover:text-[#304522]`}
                style={{ left: `calc(${active.x}% + ${Math.sin(active.angle * Math.PI / 180) * 42}px)`, top: `calc(${active.y}% - ${Math.cos(active.angle * Math.PI / 180) * 42}px)` }}>
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 transition-transform group-hover:scale-110" style={{ rotate: `${active.angle}deg` }} aria-hidden="true"><path d="m10 4-5 8h10Z" fill="currentColor" /></svg>
              </button>
            </>}
          </div>
          </>}
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-sm leading-6 text-[#62695b]"><Icon name="move" className="!h-4 !w-4" />{view === '2d' ? (connectMode ? 'Zwei Figuren anklicken: Faden spannen · Faden mit ✕ anklicken: entfernen' : 'Figuren ziehen · Augen zeigen die Blickrichtung · Kleinen Pfeil ziehen zum Drehen') : view === '3d' ? 'Brett direkt greifen und ziehen: drehen & neigen · Mausrad: zoomen' : 'Ziehen oder Pfeiltasten: umsehen · Andere Figur links auswählen'}</p>
          {view === '3d' && <p className="mt-2 text-center text-xs leading-5 text-[#62695b]">Die Brettmitte bleibt der feste Ankerpunkt. Figuren werden weiterhin in 2D angeordnet.</p>}
        </div>
        <div className="mx-auto mt-7 flex max-w-[740px] items-center justify-between border-t border-[#e1e3d9] pt-4 text-xs text-[#73766b]"><span>{figures.length} Figuren auf deinem Brett</span><span>Nur für dich. Ganz in deinem Tempo.</span></div>
      </section>

      <aside className="min-w-0 border-t border-[#e1e3d9] bg-[#fcfcf8] p-6 lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Figur gestalten</h2><span className="rounded-md bg-[#eef0e6] px-2 py-1 text-xs text-[#657453]">{active ? 'Ausgewählt' : 'Keine Auswahl'}</span></div>
        {active ? <>
          <div className="relative mt-5 flex h-36 items-center justify-center rounded-xl bg-[#f3f2ea]"><span className="h-28 w-24"><WoodenFigure color={active.color} kind={active.kind} uid="preview" angle={active.angle} /></span><span className="absolute bottom-2 right-3 text-xs text-[#73766b]">{active.kind}</span></div>
          <label className="mt-6 block text-xs font-medium" htmlFor="figure-name">Name / Bedeutung</label><input id="figure-name" value={active.name} onFocus={() => { nameEdit.current = false; }} onChange={e => { if (!nameEdit.current) { snapshot(); nameEdit.current = true; } update({ name: e.target.value }); }} className="mt-2 min-h-11 w-full rounded-lg border border-[#dcdfd3] bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-[#82916f]" />
          <h3 className="mt-6 text-sm font-medium">Holz & Lackfarben</h3><div className="mt-2 grid grid-cols-3 gap-1">{colors.map((c, i) => <button key={c} aria-label={`Farbe ${['Naturholz', 'Rot', 'Grün', 'Blau', 'Schwarz', 'Weiß'][i]}`} aria-pressed={active.color === c} onClick={() => { snapshot(); update({ color: c }); }} className={`${button} flex items-center justify-center gap-1.5 px-1`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-black/15 ${active.color === c ? 'ring-1 ring-[#6d785b] ring-offset-2' : ''}`} style={{ background: c }}>{active.color === c && <Icon name="check" className={`!h-4 !w-4 ${i > 0 && i < 5 ? 'text-white' : 'text-[#302a20]'}`} />}</span><span className="text-xs">{['Natur', 'Rot', 'Grün', 'Blau', 'Schwarz', 'Weiß'][i]}</span></button>)}</div>
          {hasFacing(active) ? <>
          <div className="mt-5 flex items-center justify-between"><label htmlFor="rotation" className="text-sm font-medium">Blickrichtung</label><span className="text-xs text-[#6e7367]">{active.angle}°</span></div><input id="rotation" aria-label="Blickrichtung in Grad" type="range" min="-180" max="180" value={active.angle} onPointerDown={snapshot} onChange={e => update({ angle: +e.target.value })} className="mt-2 min-h-11 w-full cursor-pointer accent-[#6c7b59]" />
          <button onClick={() => { snapshot(); update({ angle: (active.angle + 45 + 180) % 360 - 180 }); }} className={`${button} flex w-full items-center justify-center gap-2 border border-[#e0e2d6] text-sm hover:bg-[#eef0e5]`}><Icon name="rotate" className="!h-4 !w-4" /> Um 45° drehen</button>
          </> : <p className="mt-5 rounded-lg bg-[#f1f2e9] p-3 text-sm leading-6 text-[#62695b]">{active.kind} hat keine Blickrichtung und keine Ich-Perspektive.</p>}
          <button onClick={() => { snapshot(); setFigures(fs => fs.filter(f => f.id !== selected)); setConnections(cs => cs.filter(c => c.from !== selected && c.to !== selected)); setSelected(null); }} className={`${button} mt-3 flex w-full items-center justify-center gap-2 text-sm text-[#865c4e] hover:bg-[#f5ece7]`}><Icon name="trash" className="!h-4 !w-4" /> Figur entfernen</button>
        </> : <p className="my-8 text-sm leading-6 text-[#6d7266]">Wähle eine Figur auf dem Brett aus, um sie zu gestalten.</p>}
        <div className="mt-6 border-t border-[#e2e4d9] pt-5"><label htmlFor="notes" className="text-sm font-semibold">Gedanken & Notizen</label><textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Was wird sichtbar? Was verändert sich?" className="mt-3 min-h-28 w-full resize-y rounded-lg border border-[#e0e2d6] bg-transparent p-3 text-sm leading-6 outline-none placeholder:text-[#787b70] focus:ring-2 focus:ring-[#82916f]" /><p className="mt-2 text-xs leading-5 text-[#73766b]">Deine Notizen werden mit der Aufstellung lokal gespeichert.</p></div>
      </aside>
    </main>
    {notice && <div role="status" className="fixed bottom-6 left-1/2 z-[100] flex w-[calc(100%-32px)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-[#35422e] px-5 py-4 text-sm text-white shadow-lg"><Icon name="check" />{notice}</div>}
  </div>;
}
