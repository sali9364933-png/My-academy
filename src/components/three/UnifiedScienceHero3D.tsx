import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp } from 'lucide-react';

export type FocusMode = 'ecosystem' | 'physics' | 'chemistry' | 'biology';

export interface UnifiedScienceHero3DProps {
  className?: string;
  defaultFocus?: FocusMode;
  titleBadge?: string;
}

const CAMERA_PRESETS: Record<FocusMode, { pos: [number, number, number]; target: [number, number, number] }> = {
  ecosystem: { pos: [0, 1.4, 9.2], target: [0, 0, 0] },
  physics: { pos: [-3.4, 1.3, 5.2], target: [-3.1, 0.2, 0] },
  chemistry: { pos: [0.3, 1.6, 5.0], target: [0, 0.1, 0] },
  biology: { pos: [3.4, 1.1, 5.2], target: [3.1, 0, 0] },
};

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3(1, 1, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function UnifiedScienceHero3D({
  className = 'h-[380px] sm:h-[460px] lg:h-[520px]',
  defaultFocus = 'ecosystem',
  titleBadge,
}: UnifiedScienceHero3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const focusRef = useRef<FocusMode>(defaultFocus);
  const transitioningRef = useRef(false);

  const [focus, setFocus] = useState<FocusMode>(defaultFocus);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const handleSelectFocus = (mode: FocusMode) => {
    focusRef.current = mode;
    transitioningRef.current = true;
    setFocus(mode);
  };

  useEffect(() => {
    if (fallbackActive) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const disposables: Array<{ dispose: () => void }> = [];

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x070b14, 1);
    renderer.shadowMap.enabled = false;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.045);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    disposables.push(envTarget);
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const initialPreset = CAMERA_PRESETS[focusRef.current];
    camera.position.set(...initialPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = false;
    controls.minPolarAngle = Math.PI * 0.25;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.addEventListener('start', () => {
      transitioningRef.current = false;
    });

    // Studio 3-point + cool hemisphere lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0b1120, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    const physicsAccentLight = new THREE.PointLight(0x22d3ee, 4.5, 9);
    physicsAccentLight.position.set(-3.2, 1.2, 2.5);
    scene.add(physicsAccentLight);

    const chemAccentLight = new THREE.PointLight(0xa855f7, 4.5, 9);
    chemAccentLight.position.set(0, 1.5, 2.6);
    scene.add(chemAccentLight);

    const bioAccentLight = new THREE.PointLight(0x10b981, 4.5, 9);
    bioAccentLight.position.set(3.2, 1.2, 2.5);
    scene.add(bioAccentLight);

    // ---------------------------------------------------------
    // 1. PHYSICS ZONE: Quantum Atomic Orbitals (Cyan #22D3EE)
    // ---------------------------------------------------------
    const physicsGroup = new THREE.Group();
    physicsGroup.position.set(-3.1, 0.1, 0);

    const nucleusGeo = new THREE.IcosahedronGeometry(0.36, 2);
    const nucleusMat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.85,
      clearcoat: 1.0,
    });
    const nucleus = new THREE.Mesh(nucleusGeo, nucleusMat);
    physicsGroup.add(nucleus);
    disposables.push(nucleusGeo, nucleusMat);

    const coreRingGeo = new THREE.TorusGeometry(0.55, 0.03, 12, 48);
    const coreRingMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      metalness: 0.9,
      roughness: 0.2,
    });
    const coreRing = new THREE.Mesh(coreRingGeo, coreRingMat);
    physicsGroup.add(coreRing);
    disposables.push(coreRingGeo, coreRingMat);

    const orbitalGeo = new THREE.TorusGeometry(1.38, 0.024, 12, 72);
    const orbitalMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.75,
    });
    const electronGeo = new THREE.SphereGeometry(0.1, 16, 16);
    const electronMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      roughness: 0.1,
      metalness: 0.3,
    });
    disposables.push(orbitalGeo, orbitalMat, electronGeo, electronMat);

    const orbitalRings: THREE.Group[] = [];
    const electrons: Array<{ mesh: THREE.Mesh; radius: number; speed: number; phase: number }> = [];
    const tilts: Array<[number, number, number]> = [
      [Math.PI / 3, 0.2, 0],
      [-Math.PI / 3, 0.4, Math.PI / 4],
      [Math.PI / 2.2, -0.5, -Math.PI / 4],
    ];

    tilts.forEach((tilt, idx) => {
      const ringHolder = new THREE.Group();
      ringHolder.rotation.set(tilt[0], tilt[1], tilt[2]);
      const ringMesh = new THREE.Mesh(orbitalGeo, orbitalMat);
      ringHolder.add(ringMesh);

      const eMesh = new THREE.Mesh(electronGeo, electronMat);
      ringHolder.add(eMesh);
      electrons.push({ mesh: eMesh, radius: 1.38, speed: 1.4 + idx * 0.45, phase: idx * 2.1 });

      physicsGroup.add(ringHolder);
      orbitalRings.push(ringHolder);
    });

    scene.add(physicsGroup);

    // ---------------------------------------------------------
    // 2. CHEMISTRY ZONE: 3D Molecular Lattice (Violet #A855F7)
    // ---------------------------------------------------------
    const chemistryGroup = new THREE.Group();
    chemistryGroup.position.set(0, 0.1, 0);

    const atomGeo = new THREE.SphereGeometry(0.22, 20, 20);
    const ligandGeo = new THREE.SphereGeometry(0.14, 16, 16);
    const atomMat = new THREE.MeshPhysicalMaterial({
      color: 0xa855f7,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8,
      clearcoat: 0.9,
    });
    const centerAtomMat = new THREE.MeshPhysicalMaterial({
      color: 0xf3e8ff,
      emissive: 0x9333ea,
      emissiveIntensity: 0.7,
      roughness: 0.15,
      metalness: 0.92,
    });
    const bondMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      metalness: 0.7,
      roughness: 0.35,
    });
    disposables.push(atomGeo, ligandGeo, atomMat, centerAtomMat, bondMat);

    const centerAtom = new THREE.Mesh(atomGeo, centerAtomMat);
    centerAtom.scale.setScalar(1.25);
    chemistryGroup.add(centerAtom);

    const ringRadius = 1.05;
    const hexPoints: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const zOffset = (i % 2 === 0 ? 1 : -1) * 0.24;
      const p = new THREE.Vector3(Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius, zOffset);
      hexPoints.push(p);

      const atomMesh = new THREE.Mesh(atomGeo, atomMat);
      atomMesh.position.copy(p);
      chemistryGroup.add(atomMesh);

      // Outer ligand atom
      const outerPos = p.clone().multiplyScalar(1.52);
      const ligand = new THREE.Mesh(ligandGeo, centerAtomMat);
      ligand.position.copy(outerPos);
      chemistryGroup.add(ligand);

      const ligandDir = new THREE.Vector3().subVectors(outerPos, p);
      const ligandBondGeo = new THREE.CylinderGeometry(0.032, 0.032, ligandDir.length(), 8);
      const ligandBond = new THREE.Mesh(ligandBondGeo, bondMat);
      ligandBond.position.copy(p).addScaledVector(ligandDir, 0.5);
      ligandBond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ligandDir.normalize());
      chemistryGroup.add(ligandBond);
      disposables.push(ligandBondGeo);

      // Radial spoke to center
      const spokeDir = p.clone();
      const spokeGeo = new THREE.CylinderGeometry(0.025, 0.025, spokeDir.length(), 8);
      const spoke = new THREE.Mesh(spokeGeo, bondMat);
      spoke.position.copy(spokeDir).multiplyScalar(0.5);
      spoke.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spokeDir.normalize());
      chemistryGroup.add(spoke);
      disposables.push(spokeGeo);
    }

    for (let i = 0; i < 6; i++) {
      const a = hexPoints[i];
      const b = hexPoints[(i + 1) % 6];
      const dir = new THREE.Vector3().subVectors(b, a);
      const bondGeo = new THREE.CylinderGeometry(0.045, 0.045, dir.length(), 10);
      const bond = new THREE.Mesh(bondGeo, bondMat);
      bond.position.copy(a).addScaledVector(dir, 0.5);
      bond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      chemistryGroup.add(bond);
      disposables.push(bondGeo);
    }

    scene.add(chemistryGroup);

    // ---------------------------------------------------------
    // 3. BIOLOGY ZONE: 3D DNA Double Helix (Emerald #10B981)
    // ---------------------------------------------------------
    const biologyGroup = new THREE.Group();
    biologyGroup.position.set(3.1, 0, 0);
    biologyGroup.rotation.z = 0.22;

    const helixPts1: THREE.Vector3[] = [];
    const helixPts2: THREE.Vector3[] = [];
    const turns = 1.65;
    const heightSpan = 3.1;
    const radiusHelix = 0.65;
    const samples = 44;

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const angle = t * Math.PI * 2 * turns;
      const y = (t - 0.5) * heightSpan;
      helixPts1.push(new THREE.Vector3(Math.cos(angle) * radiusHelix, y, Math.sin(angle) * radiusHelix));
      helixPts2.push(
        new THREE.Vector3(Math.cos(angle + Math.PI) * radiusHelix, y, Math.sin(angle + Math.PI) * radiusHelix)
      );
    }

    const curve1 = new THREE.CatmullRomCurve3(helixPts1);
    const curve2 = new THREE.CatmullRomCurve3(helixPts2);
    const strandGeo1 = new THREE.TubeGeometry(curve1, 64, 0.065, 10, false);
    const strandGeo2 = new THREE.TubeGeometry(curve2, 64, 0.065, 10, false);
    const strandMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.72,
      clearcoat: 0.8,
    });
    const rungMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x059669,
      emissiveIntensity: 0.4,
      roughness: 0.4,
      metalness: 0.4,
    });
    const nucleotideGeo = new THREE.SphereGeometry(0.095, 12, 12);
    disposables.push(strandGeo1, strandGeo2, strandMat, rungMat, nucleotideGeo);

    biologyGroup.add(new THREE.Mesh(strandGeo1, strandMat));
    biologyGroup.add(new THREE.Mesh(strandGeo2, strandMat));

    const rungCount = 12;
    const rungGeo = new THREE.CylinderGeometry(0.028, 0.028, radiusHelix * 2, 8);
    disposables.push(rungGeo);

    for (let i = 0; i < rungCount; i++) {
      const t = (i + 0.5) / rungCount;
      const p1 = curve1.getPointAt(t);
      const p2 = curve2.getPointAt(t);
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const rung = new THREE.Mesh(rungGeo, rungMat);
      rung.position.copy(p1).addScaledVector(dir, 0.5);
      rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      biologyGroup.add(rung);

      const cap1 = new THREE.Mesh(nucleotideGeo, strandMat);
      cap1.position.copy(p1);
      biologyGroup.add(cap1);

      const cap2 = new THREE.Mesh(nucleotideGeo, strandMat);
      cap2.position.copy(p2);
      biologyGroup.add(cap2);
    }

    scene.add(biologyGroup);

    // ---------------------------------------------------------
    // 4. Instanced Deep Space Quantum Particle Field
    // ---------------------------------------------------------
    const particleCount = 110;
    const pGeo = new THREE.OctahedronGeometry(0.035, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.55 });
    const instancedParticles = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    instancedParticles.frustumCulled = false;

    for (let i = 0; i < particleCount; i++) {
      _dummyPos.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 7,
        -2 - Math.random() * 8
      );
      _dummyScale.setScalar(0.6 + Math.random() * 1.1);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      instancedParticles.setMatrixAt(i, _dummyMat);
    }
    instancedParticles.instanceMatrix.needsUpdate = true;
    instancedParticles.computeBoundingSphere();
    scene.add(instancedParticles);
    disposables.push(pGeo, pMat);

    // Subtle holographic floor grid
    const gridHelper = new THREE.GridHelper(18, 24, 0x1e3a8a, 0x0f172a);
    gridHelper.position.y = -2.2;
    scene.add(gridHelper);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop with software WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Physics orbital animation
      physicsGroup.rotation.y = elapsed * 0.25;
      nucleus.rotation.x = elapsed * 0.6;
      electrons.forEach((e) => {
        const angle = elapsed * e.speed + e.phase;
        e.mesh.position.set(Math.cos(angle) * e.radius, Math.sin(angle) * e.radius, 0);
      });

      // Chemistry lattice float & rotation
      chemistryGroup.rotation.y = elapsed * 0.35;
      chemistryGroup.rotation.x = Math.sin(elapsed * 0.5) * 0.18;
      chemistryGroup.position.y = 0.1 + Math.sin(elapsed * 1.1) * 0.12;

      // Biology helix spin
      biologyGroup.rotation.y = elapsed * 0.55;

      // Subtle starfield drift
      instancedParticles.rotation.y = elapsed * 0.02;

      // Smooth damped camera preset transitions
      if (transitioningRef.current) {
        const preset = CAMERA_PRESETS[focusRef.current];
        _targetPos.set(...preset.pos);
        _targetLook.set(...preset.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 4.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 4.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 4.5, dt);

        if (
          camera.position.distanceTo(_targetPos) < 0.03 &&
          controls.target.distanceTo(_targetLook) < 0.03
        ) {
          transitioningRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    let lastWidth = width;
    let lastHeight = height;
    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0 || (w === lastWidth && h === lastHeight)) return;
      lastWidth = w;
      lastHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [fallbackActive]);

  return (
    <div className={`relative w-full ${className} rounded-2xl border border-white/10 bg-[#070B14] overflow-hidden`}>
      {titleBadge && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#0D1525]/95 px-3 py-1.5 text-[11px] font-medium text-slate-200">
          {titleBadge}
        </div>
      )}

      {fallbackActive ? (
        <img
          src="/src/assets/images/hero_science_ecosystem_1796020394591.jpg"
          alt="Unified 3D Scientific Ecosystem combining Physics orbitals, Chemistry lattice, and Biology DNA double helix"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      {!fallbackActive && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center px-3 z-10">
          <button
            type="button"
            onClick={() => setControlsCollapsed((prev) => !prev)}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#0D1525]/95 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white transition-colors"
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show 3D Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!controlsCollapsed && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0D1525]/95 p-1.5 shadow-xl">
              {(
                [
                  { id: 'ecosystem', label: 'Unified Lab', accent: 'text-white bg-[#0B3D91]' },
                  { id: 'physics', label: 'Physics Orbitals', accent: 'text-[#070B14] bg-[#22D3EE]' },
                  { id: 'chemistry', label: 'Chemistry Lattice', accent: 'text-white bg-[#A855F7]' },
                  { id: 'biology', label: 'Biology DNA', accent: 'text-[#070B14] bg-[#10B981]' },
                ] as const
              ).map((tab) => {
                const active = focus === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectFocus(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active ? tab.accent : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
