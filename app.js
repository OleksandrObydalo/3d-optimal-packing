import * as THREE from "three";
import { OrbitControls } from "three/controls/OrbitControls";

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1720);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 8, 20);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 5;
controls.maxDistance = 80;
controls.maxPolarAngle = Math.PI * 0.95;
controls.target.set(0, 2, 0);

// Lights
const amb = new THREE.HemisphereLight(0xffffff, 0x444466, 0.7);
scene.add(amb);
const dir = new THREE.DirectionalLight(0xffffff, 0.8);
dir.position.set(10, 20, 10);
scene.add(dir);

// Box (visual)
const BOX_SIZE = 16;
const boxGeo = new THREE.BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE);
const boxMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, opacity: 0.08, transparent: true });
const boxMesh = new THREE.Mesh(boxGeo, boxMat);
boxMesh.position.y = BOX_SIZE / 2 - BOX_SIZE/2; // center at origin
scene.add(boxMesh);

// sphere container
let spheres = [];
const group = new THREE.Group();
scene.add(group);

// Utility
function rand(min, max){ return Math.random() * (max - min) + min; }
function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }

// Create geometry cache to save memory
const geoCache = {};
function getSphereGeo(r){
  const key = Math.round(r*100);
  if(!geoCache[key]) geoCache[key] = new THREE.SphereGeometry(r, 28, 20);
  return geoCache[key];
}

// Generate random packing initial placement
function generate(count = 50, rmin = 0.5, rmax = 1.5){
  // clear
  spheres.forEach(s => group.remove(s.mesh));
  spheres = [];

  for(let i=0;i<count;i++){
    const r = rand(rmin, rmax);
    const pos = new THREE.Vector3(
      rand(-BOX_SIZE/2 + r, BOX_SIZE/2 - r),
      rand(-BOX_SIZE/2 + r, BOX_SIZE/2 - r),
      rand(-BOX_SIZE/2 + r, BOX_SIZE/2 - r)
    );
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(Math.random(), 0.6, 0.5), roughness:0.4, metalness:0.1 });
    const mesh = new THREE.Mesh(getSphereGeo(r), mat);
    mesh.position.copy(pos);
    mesh.userData.radius = r;
    group.add(mesh);
    spheres.push({ mesh, r, pos });
  }
}

// Simple iterative overlap resolution (relaxation).
let relaxing = false;
let relaxId = 0;
async function relax(step = 0.1, maxIter = 2000){
  if(relaxing) return;
  relaxing = true;
  document.getElementById('relax').disabled = true;
  document.getElementById('stop').disabled = false;

  const dt = clamp(step, 0.01, 0.5);
  let iter = 0;
  while(relaxing && iter < maxIter){
    let moved = 0;
    // pairwise push
    for(let i=0;i<spheres.length;i++){
      const A = spheres[i];
      for(let j=i+1;j<spheres.length;j++){
        const B = spheres[j];
        const pa = A.mesh.position;
        const pb = B.mesh.position;
        const diff = new THREE.Vector3().subVectors(pb, pa);
        const dist = diff.length();
        const want = A.r + B.r;
        if(dist === 0){
          // jitter
          diff.set(rand(-1,1), rand(-1,1), rand(-1,1)).normalize();
        }
        const overlap = want - dist;
        if(overlap > 0){
          const push = diff.normalize().multiplyScalar(overlap * 0.5 * dt);
          pb.add(push);
          pa.sub(push);
          moved += overlap;
        }
      }
      // enforce walls (keep inside cube)
      const p = A.mesh.position;
      const r = A.r;
      p.x = clamp(p.x, -BOX_SIZE/2 + r, BOX_SIZE/2 - r);
      p.y = clamp(p.y, -BOX_SIZE/2 + r, BOX_SIZE/2 - r);
      p.z = clamp(p.z, -BOX_SIZE/2 + r, BOX_SIZE/2 - r);
    }

    // apply positions
    spheres.forEach(s => s.mesh.position.copy(s.mesh.position));

    iter++;
    if(moved < 1e-3) break;
    // let UI breathe
    if(iter % 20 === 0) await new Promise(r => requestAnimationFrame(r));
  }
  relaxing = false;
  document.getElementById('relax').disabled = false;
  document.getElementById('stop').disabled = true;
}

// UI wiring
const countEl = document.getElementById('count');
const countVal = document.getElementById('countVal');
const rminEl = document.getElementById('rmin');
const rmaxEl = document.getElementById('rmax');
const generateBtn = document.getElementById('generate');
const relaxBtn = document.getElementById('relax');
const stopBtn = document.getElementById('stop');
const stepEl = document.getElementById('step');
const stepVal = document.getElementById('stepVal');

countEl.addEventListener('input', ()=> countVal.textContent = countEl.value );
stepEl.addEventListener('input', ()=> stepVal.textContent = Number(stepEl.value).toFixed(2) );

generateBtn.addEventListener('click', ()=>{
  const c = parseInt(countEl.value,10);
  const rmin = parseFloat(rminEl.value) || 0.5;
  const rmax = parseFloat(rmaxEl.value) || 1.5;
  generate(c, Math.min(rmin,rmax), Math.max(rmin,rmax));
});

relaxBtn.addEventListener('click', ()=> {
  const st = parseFloat(stepEl.value);
  relax(st);
});

stopBtn.addEventListener('click', ()=> { relaxing = false; });

// initial
generate(50, 0.5, 1.5);

// animate
function onWindowResize(){
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onWindowResize);

function animate(){
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();