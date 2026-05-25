// ════════════════════════════════════════════════════════════
//  MediExplain — app.js
//  Three.js scene + API integration
// ════════════════════════════════════════════════════════════

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ────────────────────────────────────────────────────────────
// 1. SCENE SETUP
// ────────────────────────────────────────────────────────────
const container = document.getElementById('canvas-container');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050810);

// Subtle fog matches dark background
scene.fog = new THREE.FogExp2(0x050810, 0.018);

// PerspectiveCamera
const camera = new THREE.PerspectiveCamera(
  50,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);
camera.position.set(0, 1.4, 5);

// WebGLRenderer
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
container.appendChild(renderer.domElement);

// OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 1.5;
controls.maxDistance = 12;
controls.maxPolarAngle = Math.PI * 0.85;

// ────────────────────────────────────────────────────────────
// 2. LIGHTING
// ────────────────────────────────────────────────────────────

// AmbientLight — soft blue-tinted fill
const ambientLight = new THREE.AmbientLight(0x8aa4ff, 0.55);
scene.add(ambientLight);

// HemisphereLight — bright fill from all angles (sky + ground)
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x7c3aed, 1.0);
hemiLight.position.set(0, 10, 0);
scene.add(hemiLight);

// DirectionalLight — key light (casts shadows)
const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
dirLight.position.set(3, 6, 4);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 20;
scene.add(dirLight);

// Rim light (cyan — matches UI accent)
const rimLight = new THREE.DirectionalLight(0x00ffff, 0.6);
rimLight.position.set(-4, 2, -3);
scene.add(rimLight);

// Ground bounce (warm subtle fill from below)
const groundLight = new THREE.PointLight(0x7c3aed, 0.8, 6);
groundLight.position.set(0, -0.5, 0);
scene.add(groundLight);

// ────────────────────────────────────────────────────────────
// 3. PARTICLE BACKGROUND
// ────────────────────────────────────────────────────────────
(function buildParticles() {
  const count = 1800;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    pos[i] = (Math.random() - 0.5) * 22;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0x3a5580,
    size: 0.04,
    transparent: true,
    opacity: 0.55,
    sizeAttenuation: true,
  });
  scene.add(new THREE.Points(geo, mat));
})();

// ────────────────────────────────────────────────────────────
// 4. MODEL LOADING
// ────────────────────────────────────────────────────────────
let loadedModel = null;

// Default bone-white material
const defaultMat = new THREE.MeshStandardMaterial({
  color: 0xe8e0d4,
  roughness: 0.6,
  metalness: 0.1,
});

// Vibrant glowing neon cyan highlight material (0x00ffff)
const highlightMat = new THREE.MeshStandardMaterial({
  color: 0x00ffff,
  emissive: new THREE.Color(0x00ffff),
  emissiveIntensity: 1.4,
  roughness: 0.25,
  metalness: 0.35,
});

const loader = new GLTFLoader();

/**
 * loadModel — loads the skeleton .glb, centres and scales it to fit the view.
 * Falls back gracefully if the file is missing (placeholder sphere shown).
 */
function loadModel() {
  loader.load(
    './3d_models/skeleton.glb',

    // onLoad
    (gltf) => {
      loadedModel = gltf.scene;

      // Auto-center & auto-scale model
      const box = new THREE.Box3().setFromObject(loadedModel);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);

      // Scale uniformly so largest dimension is exactly 10 units
      const desiredSize = 10;
      const scale = desiredSize / maxDim;
      loadedModel.scale.setScalar(scale);

      // Recompute bounding box after scaling
      const scaledBox = new THREE.Box3().setFromObject(loadedModel);
      const scaledCenter = scaledBox.getCenter(new THREE.Vector3());

      // Reposition so center is exactly at (0, 0, 0)
      loadedModel.position.sub(scaledCenter);

      // Enable shadows & assign default bone-white material
      loadedModel.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.userData.originalMaterial = defaultMat.clone();
          node.material = node.userData.originalMaterial;
        }
      });

      scene.add(loadedModel);

      // Position camera and controls to frame the model
      camera.position.set(0, 0, 15);
      controls.target.set(0, 0, 0);
      controls.update();

      console.info('[MediExplain] Model loaded & centered:', loadedModel.name || 'skeleton.glb');
    },

    // onProgress
    (xhr) => {
      const pct = Math.round((xhr.loaded / (xhr.total || 1)) * 100);
      console.info(`[MediExplain] Loading model… ${pct}%`);
    },

    // onError — show fallback placeholder
    (err) => {
      console.warn('[MediExplain] Could not load skeleton.glb:', err.message || err);
      showPlaceholderModel();
    }
  );
}

/** Fallback: a simple glowing sphere when no .glb is available */
function showPlaceholderModel() {
  const geo = new THREE.SphereGeometry(0.9, 48, 48);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a6080, roughness: 0.35, metalness: 0.5,
    emissive: new THREE.Color(0x0a1f3a), emissiveIntensity: 0.6,
    wireframe: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 1, 0);
  mesh.castShadow = true;
  scene.add(mesh);

  // Slow auto-rotate the placeholder
  loadedModel = { traverse: () => {}, _placeholder: mesh };
}

loadModel();

// ────────────────────────────────────────────────────────────
// 5. HIGHLIGHT FUNCTION
// ────────────────────────────────────────────────────────────

/**
 * highlightParts(meshNames)
 *
 * Traverses the 3D model, resets all isMesh materials to default
 * bone-white, then applies a vibrant glowing neon cyan (0x00ffff)
 * emissive color to any mesh whose name matches the input array.
 *
 * @param {string[]} meshNames – array of anatomical mesh name strings
 *                               returned by the API.
 */
function highlightParts(meshNames) {
  if (!loadedModel || !Array.isArray(meshNames)) return;

  const targets = meshNames.map((n) => n.trim().toLowerCase());

  loadedModel.traverse((node) => {
    if (!node.isMesh) return;

    // Reset to default bone-white material
    const nodeName = (node.name || '').toLowerCase();
    const shouldHighlight = targets.some(
      (t) => nodeName.includes(t) || t.includes(nodeName.split('_')[0])
    );

    if (shouldHighlight) {
      // Apply neon cyan (0x00ffff) emissive glow
      node.material = highlightMat.clone();
      node.userData.isHighlighted = true;
    } else {
      node.material = node.userData.originalMaterial || defaultMat.clone();
      node.userData.isHighlighted = false;
    }
  });
}

// ────────────────────────────────────────────────────────────
// 6. ANIMATION LOOP
// ────────────────────────────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const elapsed = clock.getElapsedTime();

  // Gentle auto-rotation when not dragging
  if (loadedModel && loadedModel.traverse && !controls.isPointerDown) {
    if (loadedModel._placeholder) {
      loadedModel._placeholder.rotation.y = elapsed * 0.4;
    } else {
      loadedModel.rotation.y = elapsed * 0.18;
    }
  }

  // Pulse emissive on highlighted meshes
  if (loadedModel && loadedModel.traverse) {
    loadedModel.traverse((node) => {
      if (node.isMesh && node.userData.isHighlighted) {
        node.material.emissiveIntensity = 1.0 + 0.6 * Math.sin(elapsed * 3.5);
      }
    });
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

// ────────────────────────────────────────────────────────────
// 7. RESIZE HANDLER
// ────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

// ────────────────────────────────────────────────────────────
// 8. API INTEGRATION — Translate & Visualize button
// ────────────────────────────────────────────────────────────
const translateBtn = document.getElementById('translate-btn');
const medicalInput = document.getElementById('medical-input');
const resultsList  = document.getElementById('results-list');

const API_ENDPOINT = 'http://127.0.0.1:8000/api/process/';

/** Simple HTML escape to prevent XSS from API content */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * renderResults — builds the results UI into the <ul> from the API payload.
 * @param {{ summary: string[], highlight_meshes: string[] }} data
 */
function renderResults(data) {
  const { summary = [], highlight_meshes = [] } = data;

  let html = '';

  // ── Summary bullets (each as a <li>)
  if (summary.length) {
    html += `<li class="summary-label">Plain-English Summary</li>`;
    summary.forEach((point) => {
      html += `<li class="summary-item"><span class="bullet-dot"></span><span>${escapeHtml(point)}</span></li>`;
    });
  }

  // ── Highlighted mesh tags
  if (highlight_meshes.length) {
    html += `<li class="mesh-label">Body Parts Identified</li>`;
    html += `<li><div class="mesh-tags">`;
    highlight_meshes.forEach((name) => {
      html += `<span class="mesh-tag">${escapeHtml(name)}</span>`;
    });
    html += `</div></li>`;
  }

  if (!html) {
    html = `<li class="error-msg">The model returned an empty response. Please try again.</li>`;
  }

  resultsList.innerHTML = html;
  resultsList.classList.add('has-results');
}

translateBtn.addEventListener('click', async () => {
  const text = medicalInput.value.trim();

  if (!text) {
    resultsList.innerHTML = `<li class="error-msg">⚠ Please paste a medical report before translating.</li>`;
    resultsList.classList.remove('has-results');
    return;
  }

  // ── Loading state
  translateBtn.classList.add('loading');
  translateBtn.disabled = true;
  resultsList.innerHTML = `<li class="results-placeholder"><div class="placeholder-icon">⚙️</div><p>Analysing your report with Gemini AI…</p></li>`;
  resultsList.classList.remove('has-results');

  try {
    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server error ${response.status}`);
    }

    const data = await response.json();

    // Render summary in the results <ul>
    renderResults(data);

    // Highlight matching meshes on the 3D model
    highlightParts(data.highlight_meshes || []);

  } catch (err) {
    console.error('[MediExplain] API error:', err);
    resultsList.innerHTML = `<li class="error-msg">⚠ ${escapeHtml(err.message || 'Something went wrong. Is the Django server running?')}</li>`;
    resultsList.classList.remove('has-results');
  } finally {
    translateBtn.classList.remove('loading');
    translateBtn.disabled = false;
  }
});
