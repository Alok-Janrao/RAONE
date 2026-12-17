/* ============================================================
   hologram.js — Clean Holographic Pedestal & Rings (NO Faces)
   ============================================================ */

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.module.js";

let scene, camera, renderer, energyDisc, particles, ringsGroup;
let pulseBoost = 0;
let mouseX = 0, mouseY = 0;

export function initRavanHologram() {
    const canvas = document.getElementById("brainCanvas");
    const stage = document.getElementById("brainStage");
    if (!canvas || !stage) return;

    const W = stage.clientWidth || 640;
    const H = stage.clientHeight || 470;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020611, 0.03);

    camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 100);
    camera.position.set(0, 0.4, 11.5);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Energy pedestal below
    energyDisc = new THREE.Group();
    for (let i = 0; i < 6; i++) {
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(1.6 + i * 0.42, 0.02, 8, 140),
            new THREE.MeshBasicMaterial({
                color: 0x00d9ff,
                transparent: true,
                opacity: 0.6 - i * 0.08,
                blending: THREE.AdditiveBlending,
            })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -2.0;
        energyDisc.add(ring);
    }

    // Vertical light beam from pedestal
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 1.0, 2.4, 24, 1, true),
        new THREE.MeshBasicMaterial({
            color: 0x00eaff,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
        })
    );
    beam.position.y = -1.0;
    energyDisc.add(beam);
    scene.add(energyDisc);

    // Orbital holographic arcs
    ringsGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
        const arc = new THREE.Mesh(
            new THREE.TorusGeometry(3.2 + i * 0.38, 0.007, 6, 200),
            new THREE.MeshBasicMaterial({
                color: 0x00bfff,
                transparent: true,
                opacity: 0.16,
            })
        );
        arc.rotation.x = Math.PI / 2 + (i % 2 ? 0.25 : -0.25);
        arc.rotation.z = i * 0.6;
        ringsGroup.add(arc);
    }
    scene.add(ringsGroup);

    // Floating particles
    const pCount = 1200;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 12;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 8;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 7;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    particles = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
            color: 0x4ee6ff,
            size: 0.03,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
        })
    );
    scene.add(particles);

    window.addEventListener("mousemove", (e) => {
        const rect = stage.getBoundingClientRect();
        mouseX = (e.clientX - rect.left) / rect.width - 0.5;
        mouseY = (e.clientY - rect.top) / rect.height - 0.5;
    });

    const clock = new THREE.Clock();
    function animate() {
        requestAnimationFrame(animate);
        const t = clock.getElapsedTime();

        energyDisc.rotation.y = t * 0.2;
        ringsGroup.rotation.y = t * 0.12;
        ringsGroup.rotation.x = Math.sin(t * 0.4) * 0.06 + mouseY * 0.08;

        particles.rotation.y = t * 0.015;
        pulseBoost *= 0.92;
        energyDisc.scale.setScalar(1 + pulseBoost * 0.12);

        renderer.render(scene, camera);
    }
    animate();

    window.addEventListener("resize", () => {
        const W2 = stage.clientWidth || 640;
        const H2 = stage.clientHeight || 470;
        camera.aspect = W2 / H2;
        camera.updateProjectionMatrix();
        renderer.setSize(W2, H2, false);
    });
}