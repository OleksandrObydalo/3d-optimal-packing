import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let scene, camera, renderer, controls;
let spheres = [];
let containerMesh;
const containerSize = 10;

const numSpheresInput = document.getElementById('numSpheres');
const resetButton = document.getElementById('resetButton');

const relaxBtn = document.getElementById('relaxBtn');
const stopBtn = document.getElementById('stopBtn');
const rminInput = document.getElementById('rmin');
const rmaxInput = document.getElementById('rmax');
const numVal = document.getElementById('numVal');
const stepInput = document.getElementById('step');
const stepVal = document.getElementById('stepVal');

numVal.textContent = numSpheresInput.value;
numSpheresInput.addEventListener('input', ()=> numVal.textContent = numSpheresInput.value );
stepInput.addEventListener('input', ()=> stepVal.textContent = Number(stepInput.value).toFixed(2) );

let relaxFlag = false;

function init() {
    // Сцена
    scene = new THREE.Scene();

    // Камера
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 12, 24);

    // Рендерер
    const container = document.getElementById('container');
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x0f1720);
    container.appendChild(renderer.domElement);

    // Освещение
    const ambientLight = new THREE.HemisphereLight(0xffffff, 0x444466, 0.8);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.9);
    directionalLight.position.set(5, 10, 7.5);
    scene.add(directionalLight);

    // Контроллер камеры
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.95;

    // Создание объектов
    createContainer();
    createSpheres(parseInt(numSpheresInput.value, 10), parseFloat(rminInput.value), parseFloat(rmaxInput.value));

    // Обработчики событий
    resetButton.addEventListener('click', ()=> createSpheres(parseInt(numSpheresInput.value, 10), parseFloat(rminInput.value), parseFloat(rmaxInput.value)));
    window.addEventListener('resize', onWindowResize);

    relaxBtn.addEventListener('click', ()=> startRelax(parseFloat(stepInput.value)));
    stopBtn.addEventListener('click', ()=> { relaxFlag = false; });

    animate();
}

function createContainer() {
    if(containerMesh) scene.remove(containerMesh);
    const geometry = new THREE.BoxGeometry(containerSize, containerSize, containerSize);
    const material = new THREE.MeshBasicMaterial({ color: 0xaaaaaa, wireframe: true, transparent: true, opacity: 0.25 });
    containerMesh = new THREE.Mesh(geometry, material);
    scene.add(containerMesh);
}

// Geometry cache
const geoCache = {};
function sphereGeo(radius){
    const key = Math.round(radius*100);
    if(!geoCache[key]) geoCache[key] = new THREE.SphereGeometry(radius, 18, 14);
    return geoCache[key];
}

function createSpheres(count, rmin = 0.5, rmax = 1.5) {
    // Удаляем старые шары
    spheres.forEach(sphere => scene.remove(sphere.mesh));
    spheres = [];

    for (let i = 0; i < count; i++) {
        const radius = Math.random() * (rmax - rmin) + rmin;
        const geometry = sphereGeo(radius);
        const material = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setHSL(Math.random(), 0.7, 0.5),
            roughness: 0.35,
            metalness: 0.05
        });
        const sphere = new THREE.Mesh(geometry, material);

        // Случайная позиция внутри куба
        sphere.position.set(
            (Math.random() - 0.5) * (containerSize - radius * 2),
            (Math.random() - 0.5) * (containerSize - radius * 2),
            (Math.random() - 0.5) * (containerSize - radius * 2)
        );

        sphere.userData.radius = radius;
        spheres.push({ mesh: sphere, r: radius });
        scene.add(sphere);
    }
}

function onWindowResize() {
    const container = document.getElementById('container');
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

function animate() {
    requestAnimationFrame(animate);

    // Простая физика для "упаковки" выполняется только при флаге релакса внутри отдельной функции
    controls.update();
    renderer.render(scene, camera);
}

function startRelax(step = 0.1){
    if(relaxFlag) return;
    relaxFlag = true;
    relaxBtn.disabled = true;
    stopBtn.disabled = false;
    runRelaxLoop(step).then(()=> {
      relaxFlag = false;
      relaxBtn.disabled = false;
      stopBtn.disabled = true;
    });
}

async function runRelaxLoop(step = 0.1){
    const dt = Math.max(0.01, Math.min(0.5, step));
    let iter = 0;
    const maxIter = 5000;
    const halfSize = containerSize/2;

    while(relaxFlag && iter < maxIter){
        let moved = 0;
        // spatial partitioning simple grid could be added here; for now use pairwise with small optimizations
        for(let i=0;i<spheres.length;i++){
            const A = spheres[i];
            for(let j=i+1;j<spheres.length;j++){
                const B = spheres[j];
                const pa = A.mesh.position;
                const pb = B.mesh.position;
                const dx = pb.x - pa.x, dy = pb.y - pa.y, dz = pb.z - pa.z;
                const dist2 = dx*dx + dy*dy + dz*dz;
                const want = A.r + B.r;
                const want2 = want * want;
                if(dist2 <= 0.0000001){
                    // jitter tiny random vector
                    const jitter = 1e-3;
                    pb.x += (Math.random()-0.5)*jitter;
                    pb.y += (Math.random()-0.5)*jitter;
                    pb.z += (Math.random()-0.5)*jitter;
                    moved += jitter;
                    continue;
                }
                if(dist2 < want2){
                    const dist = Math.sqrt(dist2);
                    const overlap = (want - dist);
                    const inv = 1 / dist;
                    const nx = dx * inv, ny = dy * inv, nz = dz * inv;
                    const push = overlap * 0.5 * dt;
                    pb.x += nx * push;
                    pb.y += ny * push;
                    pb.z += nz * push;
                    pa.x -= nx * push;
                    pa.y -= ny * push;
                    pa.z -= nz * push;
                    moved += overlap;
                }
            }
            // enforce walls
            const p = A.mesh.position;
            const r = A.r;
            p.x = Math.max(-halfSize + r, Math.min(halfSize - r, p.x));
            p.y = Math.max(-halfSize + r, Math.min(halfSize - r, p.y));
            p.z = Math.max(-halfSize + r, Math.min(halfSize - r, p.z));
        }

        iter++;
        if(moved < 1e-3) break;
        // allow browser to update and be responsive
        if((iter & 15) === 0) await new Promise(r => requestAnimationFrame(r));
    }
}

// initialize
init();