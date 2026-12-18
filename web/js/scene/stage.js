// PulseKin · escenario 3D: renderer, cámara, luces, lugar y los dos avatares (Andrea a la izquierda, Lucía a la derecha).
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createAvatar} from "./avatar.js";
import {buildPlace} from "./places.js";

export const AX = {andrea: -1.4, lucia: 1.1};
// Avatares realistas (Avaturn, .glb en T-pose). Si un archivo falta o falla, se queda el muñeco genérico.
export const MODELS = {andrea: "models3d/andrea.glb", lucia: "models3d/lucia.glb"};

export function createStage(host, {practice=false}={}) {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 1.75, 5.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.95, 0);
  controls.enableDamping = true;
  controls.minDistance = 2.5; controls.maxDistance = 10;
  controls.maxPolarAngle = 1.52;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.1);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -5, right: 5, top: 5, bottom: -2, near: 1, far: 20});
  scene.add(hemi, sun);

  const placeGroup = new THREE.Group();
  scene.add(placeGroup);

  const andrea = createAvatar({name: "Andrea", top: 0x4d7fe0, bottom: 0x2d3550, hair: 0x2a1d16, skin: 0xe3b896, x: AX.andrea});
  const lucia = createAvatar({name: "Lucía", top: 0xd9a21b, bottom: 0x3b5b8c, hair: 0x3b2618, skin: 0xd9ad85, x: AX.lucia});
  scene.add(andrea.root, lucia.root);

  // etiquetas HTML que siguen a las cabezas
  const labels = {};
  for (const [k, av] of Object.entries({andrea, lucia})) {
    const el = document.createElement("div");
    el.className = `avatar-label ${k}`;
    host.appendChild(el);
    labels[k] = {el, av};
  }

  let place;
  function setPlace(name) {
    if(name===place)return;
    place=name;
    buildPlace(name, {group: placeGroup, scene, hemi, sun, avatarX: [AX.andrea, AX.lucia], practice});
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Fit both standing figures and Lucía's full length after the fall.
    camera.fov = Math.max(38, THREE.MathUtils.radToDeg(2*Math.atan(.445/camera.aspect)));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  const v = new THREE.Vector3();
  function render() {
    controls.update();
    renderer.render(scene, camera);
    const w = host.clientWidth, h = host.clientHeight;
    for (const {el, av} of Object.values(labels)) {
      v.copy(av.headPosition()); v.y += 0.38;
      v.project(camera);
      const pad=el.offsetWidth/2+5;
      const x=THREE.MathUtils.clamp((v.x+1)*w/2,pad,w-pad);
      el.style.transform = `translate(-50%, -100%) translate(${x}px, ${(1 - v.y) / 2 * h}px)`;
      el.style.display = v.z < 1 ? "" : "none";
    }
  }

  // Carga en segundo plano; onDone(nombre, ok, error) para avisar en el panel.
  function loadModels(onDone = () => {}) {
    const loader = new GLTFLoader();
    for (const [k, url] of Object.entries(MODELS)) {
      loader.loadAsync(url)
        .then(gltf => onDone(k, ({andrea, lucia})[k].useModel(gltf)))
        .catch(e => onDone(k, false, e));
    }
  }

  return {renderer, scene, camera, controls, andrea, lucia, labels, setPlace, render, loadModels};
}
