// PulseKin · esqueleto de la escena 3D (fase 0).
// Dos figuras provisionales (Andrea = referencia, Lucía = cobaya) con un corazón que late al ritmo del pulso.
// En la fase 1 se sustituyen por avatares animados y el pulso vendrá del simulador / la Mi Band 4.
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";

const host = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1020);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 1.6, 6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x223355, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(3, 5, 4);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({color: 0x1b2142}));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

function figure(color, x) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({color});
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 8, 16), mat);
  body.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 16), mat);
  head.position.y = 1.75;
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshStandardMaterial({color: 0xff3355, emissive: 0xff1133, emissiveIntensity: 0.6}));
  heart.position.set(0.1, 1.25, 0.3);
  g.add(body, head, heart);
  g.position.x = x;
  scene.add(g);
  return {g, heart};
}
const andrea = figure(0x5b8def, -1.2);
const lucia = figure(0xf2b84b, 1.2);

const bpm = {andrea: 72, lucia: 68};   // provisional: valores fijos hasta tener simulador y pulsera
document.getElementById("hr-andrea").textContent = bpm.andrea;
document.getElementById("hr-lucia").textContent = bpm.lucia;

function beat(heart, rate, t) {
  const phase = (t * rate / 60) % 1;                 // 0..1 dentro de cada latido
  const s = 1 + 0.35 * Math.exp(-phase * 14);        // pico rápido y caída
  heart.scale.setScalar(s);
}

function resize() {
  const {clientWidth: w, clientHeight: h} = host;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.position.z = Math.max(6, 6 / Math.min(1, camera.aspect * 1.2));  // alejar si la ventana es estrecha
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

renderer.setAnimationLoop(ms => {
  const t = ms / 1000;
  beat(andrea.heart, bpm.andrea, t);
  beat(lucia.heart, bpm.lucia, t);
  controls.update();
  renderer.render(scene, camera);
});
