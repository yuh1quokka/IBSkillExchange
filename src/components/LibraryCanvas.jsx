import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const makeMaterial = (color, roughness = .72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const box = (w, h, d, material, y = 0) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.y = y; return mesh; };
const makeWoodMaterial = () => { const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 512; const ctx = canvas.getContext('2d'); const gradient = ctx.createLinearGradient(0, 0, 512, 512); gradient.addColorStop(0, '#684331'); gradient.addColorStop(.45, '#3d241d'); gradient.addColorStop(1, '#75503a'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 18) { ctx.strokeStyle = y % 36 ? '#20141132' : '#bb805033'; ctx.lineWidth = y % 36 ? 2 : 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(130, y - 8, 350, y + 9, 512, y - 2); ctx.stroke(); } const texture = new THREE.CanvasTexture(canvas); texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(4, 3); return new THREE.MeshStandardMaterial({ map: texture, roughness: .76, metalness: .04 }); };

const makeNameSprite = (student, live) => { const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 150; const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = live ? 'rgba(28,25,25,.78)' : 'rgba(30,24,23,.58)'; ctx.beginPath(); ctx.roundRect(8, 18, 752, 112, 26); ctx.fill(); ctx.strokeStyle = live ? 'rgba(255,249,232,.78)' : 'rgba(214,177,117,.3)'; ctx.lineWidth = 3; ctx.stroke(); ctx.font = '64px Georgia, serif'; ctx.fillStyle = '#f8ebd0'; ctx.fillText(student.avatar || '◌', 32, 100); const name = String(student.username || 'クラスメイト'); ctx.font = `${name.length > 17 ? 40 : 55}px Georgia, serif`; ctx.fillStyle = '#fffaf0'; ctx.fillText(name, 116, 94); const texture = new THREE.CanvasTexture(canvas); const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })); sprite.scale.set(3.05, .62, 1); sprite.position.set(0, 2.05, 0); return sprite; };

function addChair(group, live) {
  const wood = makeMaterial(0x5b3424, .62);
  const cushion = makeMaterial(0x8b593d, .42, .06);
  const seat = box(.85, .16, .78, cushion, .58); seat.castShadow = true; group.add(seat);
  const back = box(.88, .9, .14, wood, 1.03); back.position.z = -.32; back.castShadow = true; group.add(back);
  const backCushion = box(.62, .58, .08, cushion, 1.04); backCushion.position.z = -.24; backCushion.castShadow = true; group.add(backCushion);
  [-.31, .31].forEach(x => { const leg = box(.11, .58, .11, wood, .27); leg.position.x = x; leg.position.z = .22; leg.castShadow = true; group.add(leg); });
  if (live) { const glowCanvas = document.createElement('canvas'); glowCanvas.width = 128; glowCanvas.height = 128; const glowContext = glowCanvas.getContext('2d'); const glowGradient = glowContext.createRadialGradient(64, 64, 6, 64, 64, 64); glowGradient.addColorStop(0, 'rgba(255,255,255,.34)'); glowGradient.addColorStop(.32, 'rgba(255,255,255,.2)'); glowGradient.addColorStop(.72, 'rgba(255,255,255,.07)'); glowGradient.addColorStop(1, 'rgba(255,255,255,0)'); glowContext.fillStyle = glowGradient; glowContext.fillRect(0, 0, 128, 128); const glowTexture = new THREE.CanvasTexture(glowCanvas); const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, opacity: .58 })); glowSprite.scale.set(2.35, 2.05, 1); glowSprite.position.set(0, 1.02, .02); glowSprite.userData.glow = true; group.add(glowSprite); const floorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthTest: false, blending: THREE.AdditiveBlending, opacity: .28 })); floorGlow.scale.set(3.1, 1.9, 1); floorGlow.position.set(0, .12, .04); floorGlow.userData.glow = true; group.add(floorGlow); }
  group.traverse(item => { if (item.isMesh) { item.castShadow = true; item.receiveShadow = true; } });
}

function addTable(scene, x, z, scale = 1) {
  const wood = makeMaterial(0x4d2b20, .58);
  const gold = makeMaterial(0xb98b4a, .42, .55);
  const table = new THREE.Group(); table.position.set(x, 0, z); table.scale.setScalar(scale);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.78, .18, 48), wood); top.position.y = 1.05; top.castShadow = true; table.add(top);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, .08, 48), gold); rim.position.y = 1.14; table.add(rim);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.38, .62, 1, 24), wood); pedestal.position.y = .52; pedestal.castShadow = true; table.add(pedestal);
  scene.add(table); return table;
}

export default function LibraryCanvas({ seats, activeByUser, onSelect }) {
  const hostRef = useRef(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x171923); scene.fog = new THREE.Fog(0x171923, 18, 34);
    const camera = new THREE.PerspectiveCamera(42, 1, .1, 100); camera.position.set(0, 15, 11); camera.lookAt(0, 0, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; host.appendChild(renderer.domElement);
    const ambient = new THREE.HemisphereLight(0xffe5c2, 0x2b1b18, 2.35); scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffd8a0, 4.4); key.position.set(-5, 12, 7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key);
    const chandelier = new THREE.PointLight(0xffd9a1, 3.2, 13); chandelier.position.set(0, 4.5, 0); scene.add(chandelier);
    const floor = box(25, .25, 19, makeWoodMaterial(), -.22); floor.receiveShadow = true; scene.add(floor);
    const rugMaterial = new THREE.MeshStandardMaterial({ color: 0x56363c, roughness: .96 }); const rug = new THREE.Mesh(new THREE.PlaneGeometry(11, 7), rugMaterial); rug.rotation.x = -Math.PI / 2; rug.position.y = -.06; rug.receiveShadow = true; scene.add(rug);
    const wall = makeMaterial(0x241d24, .92); const shelf = makeMaterial(0x4c2a20, .68); [-9.2, 9.2].forEach(x => { const bookcase = box(.55, 3.5, 17, shelf, 1.7); bookcase.position.x = x; bookcase.castShadow = true; scene.add(bookcase); });
    for (let z = -7; z <= 7; z += 1.5) [-9, 9].forEach(x => { const books = box(.18, .8 + (Math.abs(z) % 2) * .3, 1.05, makeMaterial(0x6f4a37, .72), 1.3); books.position.set(x, 1.3, z); scene.add(books); });
    const backWall = box(19, 3.5, .45, wall, 1.7); backWall.position.z = -8.9; backWall.castShadow = true; scene.add(backWall);
    const columnMaterial = makeMaterial(0x80634e, .5, .1); [-7.8, -3.9, 0, 3.9, 7.8].forEach(x => { const column = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, 4.2, 16), columnMaterial); column.position.set(x, 2.1, -8.5); column.castShadow = true; scene.add(column); });
    const windowMaterial = new THREE.MeshStandardMaterial({ color: 0x9db7d2, emissive: 0x34476a, emissiveIntensity: .45, roughness: .35 }); [-5.7, 0, 5.7].forEach(x => { const window = box(2.4, 2.1, .08, windowMaterial, 3.5); window.position.set(x, 3.5, -8.63); scene.add(window); });
    addTable(scene, 0, 0, .82); addTable(scene, -4.7, -3.6, .72); addTable(scene, 4.7, -3.6, .72); addTable(scene, -4.7, 3.9, .72); addTable(scene, 4.7, 3.9, .72);
    const particleGeometry = new THREE.BufferGeometry(); const particlePositions = new Float32Array(80 * 3); for (let index = 0; index < 80; index += 1) { particlePositions[index * 3] = (Math.random() - .5) * 18; particlePositions[index * 3 + 1] = Math.random() * 5 + .4; particlePositions[index * 3 + 2] = (Math.random() - .5) * 15; } particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3)); scene.add(new THREE.Points(particleGeometry, new THREE.PointsMaterial({ color: 0xffe5bb, size: .035, transparent: true, opacity: .45 })));
    const seatGroups = []; const liveLights = [];
    (seats || []).forEach((student, index) => {
      const angle = (index / Math.max(1, seats.length)) * Math.PI * 2 - Math.PI / 2; const radius = seats.length > 8 ? 5.4 : 4.5; const group = new THREE.Group(); group.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius); group.rotation.y = -angle - Math.PI / 2; group.userData.student = student;
      const live = Boolean(activeByUser?.[student.uid]); addChair(group, live); group.add(makeNameSprite(student, live)); if (live) { const light = new THREE.PointLight(0xffffff, 1.05, 3.8); light.position.y = 1.05; light.castShadow = false; group.add(light); liveLights.push({ light, pulse: Math.random() * Math.PI * 2 }); } scene.add(group); seatGroups.push(group);
    });
    const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2(); const click = event => { const rect = renderer.domElement.getBoundingClientRect(); pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1; raycaster.setFromCamera(pointer, camera); const hit = raycaster.intersectObjects(seatGroups, true).find(item => item.object.parent?.userData.student || item.object.userData.student); if (hit) { let node = hit.object; while (node && !node.userData.student) node = node.parent; if (node) selectRef.current({ student: node.userData.student, session: activeByUser?.[node.userData.student.uid] }); } }; renderer.domElement.addEventListener('click', click);
    const resize = () => { const width = host.clientWidth || 700; const height = host.clientHeight || 560; camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false); }; resize(); window.addEventListener('resize', resize);
    let frame; const animate = time => { liveLights.forEach(({ light, pulse }) => { light.intensity = 1.25 + Math.sin(time / 1100 + pulse) * .35; }); renderer.render(scene, camera); frame = requestAnimationFrame(animate); }; frame = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', resize); renderer.domElement.removeEventListener('click', click); renderer.dispose(); host.removeChild(renderer.domElement); };
  }, [seats, activeByUser]);
  return <div className="library-canvas" ref={hostRef} />;
}
