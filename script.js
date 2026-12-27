/* ============================================================
   RAONE HUD — script.js (FINAL CLEAN + 10-HEAD HOLOGRAM)
   ============================================================ */

import * as THREE from "three";
import { initRavanHologram, setHologramMood, triggerRavanPulse } from "./hologram.js";

let brainGroup = null;
let brainRenderer = null;

/* ============================================================
   1. THREE.JS 3D NEURAL BRAIN (kept as fallback / unused when hologram runs)
   ============================================================ */
function initBrain() {
    const canvas = document.getElementById('brainCanvas');
    const stage  = document.getElementById('brainStage');
    if (!canvas || !stage) return;

    let W = stage.clientWidth  || 640;
    let H = stage.clientHeight || 470;

    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.FogExp2(0x010509, 0.035);

    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 10.5);

    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    brainRenderer = renderer;

    scene.add(new THREE.AmbientLight(0x073b48, 2));
    const lightA = new THREE.PointLight(0x00eaff, 95, 16);
    lightA.position.set(3, 2, 5);
    scene.add(lightA);
    const lightB = new THREE.PointLight(0x005cff, 80, 14);
    lightB.position.set(-4, -2, 4);
    scene.add(lightB);

    const brain = new THREE.Group();
    scene.add(brain);
    brainGroup = brain;

    let seed = 718291;
    function rand() {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    }

    function organicNoise(x, y, z) {
        const a = Math.sin(x * 8.7 + y * 5.3 + z * 7.1);
        const b = Math.sin(x * 17.3 - z * 11.2 + y * 8.4);
        const c = Math.cos(y * 23.7 + x * 13.4);
        const d = Math.sin(z * 31.5 - y * 18.2);
        const e = Math.cos((x + y + z) * 42);
        return a * 0.045 + b * 0.025 + c * 0.018 + d * 0.012 + e * 0.007;
    }

    function createHemisphere(side) {
        const geometry = new THREE.SphereGeometry(2.10, 160, 120);
        const pos = geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
            const n = new THREE.Vector3(x, y, z).normalize();
            let displacement = organicNoise(n.x, n.y, n.z);
            displacement += Math.sin(n.x * 38 + n.z * 17) * 0.009;
            displacement += Math.cos(n.y * 44 - n.x * 21) * 0.007;
            displacement += Math.sin(n.z * 51 + n.y * 28) * 0.005;
            x *= 1.15; y *= 0.92; z *= 1.00;
            x += n.x * displacement; y += n.y * displacement; z += n.z * displacement;
            x = Math.abs(x);
            if (x < 0.80) { x = 0.05 + (x / 0.80) * 0.75; }
            x *= side;
            pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
            color: 0x087f98, emissive: 0x003c50, emissiveIntensity: 2.8,
            metalness: 0.5, roughness: 0.42, transparent: true, opacity: 0.96,
        });
        brain.add(new THREE.Mesh(geometry, material));
    }
    createHemisphere(-1); createHemisphere(1);

    function brainSurface(side, theta, phi, depth = 1) {
        let x = 2.10 * Math.cos(phi) * Math.cos(theta);
        let y = 2.10 * Math.sin(phi);
        let z = 2.10 * Math.cos(phi) * Math.sin(theta);
        x *= 1.15; y *= 0.92; z *= 1.00;
        const n = organicNoise(x, y, z);
        const fold = 1 + n + Math.sin(theta * 31 + phi * 14) * 0.006;
        x *= fold * depth; y *= fold * depth; z *= fold * depth;
        x = Math.abs(x);
        if (x < 0.80) x = 0.05 + (x / 0.80) * 0.75;
        x *= side;
        return new THREE.Vector3(x, y, z);
    }

    function createSulcus(side, type) {
        const points = [];
        const startTheta = -Math.PI + rand() * Math.PI * 2;
        const startPhi = -0.95 + rand() * 1.9;
        const length = type === 0 ? 1.4 + rand() * 1.8 : 0.35 + rand() * 0.9;
        const amplitude = type === 0 ? 0.10 + rand() * 0.18 : 0.04 + rand() * 0.09;
        const frequency = 2 + rand() * 6;
        const phase = rand() * Math.PI * 2;
        const direction = rand() > 0.5 ? 1 : -1;
        for (let i = 0; i <= 42; i++) {
            const t = i / 42;
            let theta = startTheta + direction * (t - 0.5) * length;
            let phi = startPhi;
            phi += Math.sin(t * frequency + phase) * amplitude;
            phi += Math.sin(t * 17 + phase * 1.7) * amplitude * 0.30;
            const depth = 0.946 + Math.sin(t * Math.PI) * 0.018;
            points.push(brainSurface(side, theta, phi, depth));
        }
        const curve = new THREE.CatmullRomCurve3(points);
        const grooveGeometry = new THREE.TubeGeometry(curve, 38, type === 0 ? 0.075 : 0.035, 6, false);
        brain.add(new THREE.Mesh(grooveGeometry, new THREE.MeshBasicMaterial({ color: 0x000305 })));
        const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
        brain.add(new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({ color: 0x1be3ff, transparent: true, opacity: type === 0 ? 0.45 : 0.25 })));
    }
    for (let i = 0; i < 190; i++) { createSulcus(-1, 0); createSulcus(1, 0); }
    for (let i = 0; i < 520; i++) { createSulcus(-1, 1); createSulcus(1, 1); }

    const fissure = [];
    for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        fissure.push(new THREE.Vector3(Math.sin(t * 8) * 0.018, -2.05 + t * 4.1, 1.16 + Math.sin(t * 5) * 0.06));
    }
    brain.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fissure), 100, 0.09, 8, false), new THREE.MeshBasicMaterial({ color: 0x000305 })));

    const nodeCount = 1800;
    const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0x65f6ff }), nodeCount);
    const dummy = new THREE.Object3D();
    const nodePositions = [];
    for (let i = 0; i < nodeCount; i++) {
        const side = rand() > 0.5 ? 1 : -1;
        const p = brainSurface(side, -Math.PI + rand() * Math.PI * 2, -1.25 + rand() * 2.5, 1.008);
        dummy.position.copy(p);
        dummy.scale.setScalar(0.4 + rand() * 1.8);
        dummy.updateMatrix();
        nodes.setMatrixAt(i, dummy.matrix);
        nodePositions.push(p.clone());
    }
    brain.add(nodes);

    const network = [];
    for (let i = 0; i < nodePositions.length; i += 3) {
        const a = nodePositions[i];
        let best = -1, bestDistance = 0.30;
        for (let j = i + 8; j < nodePositions.length; j += 7) {
            const d = a.distanceTo(nodePositions[j]);
            if (d < bestDistance) { bestDistance = d; best = j; }
        }
        if (best >= 0) network.push(a.x, a.y, a.z, nodePositions[best].x, nodePositions[best].y, nodePositions[best].z);
    }
    const networkGeometry = new THREE.BufferGeometry();
    networkGeometry.setAttribute("position", new THREE.Float32BufferAttribute(network, 3));
    brain.add(new THREE.LineSegments(networkGeometry, new THREE.LineBasicMaterial({ color: 0x00aeca, transparent: true, opacity: 0.18 })));

    const particlePositions = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) {
        particlePositions[i*3] = (rand()-0.5)*7; particlePositions[i*3+1] = (rand()-0.5)*7; particlePositions[i*3+2] = (rand()-0.5)*6;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x17dff5, size: 0.014, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }));
    scene.add(particles);

    for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7 + i*0.2, 0.008, 8, 180), new THREE.MeshBasicMaterial({ color: 0x00c9e8, transparent: true, opacity: 0.11 }));
        ring.rotation.x = Math.PI / 2; ring.rotation.z = i * 0.47; brain.add(ring);
    }
    const shell = new THREE.Mesh(new THREE.SphereGeometry(2.20, 64, 48), new THREE.MeshBasicMaterial({ color: 0x00cce8, wireframe: true, transparent: true, opacity: 0.025 }));
    shell.scale.set(1.15, 0.92, 1); brain.add(shell);

    let mouseX = 0, mouseY = 0;
    window.addEventListener("mousemove", (e) => {
        const rect = stage.getBoundingClientRect();
        mouseX = (e.clientX - rect.left) / rect.width - 0.5;
        mouseY = (e.clientY - rect.top) / rect.height - 0.5;
    });

    const clock = new THREE.Clock();
    function animate() {
        requestAnimationFrame(animate);
        const time = clock.getElapsedTime();
        brain.rotation.y = time * 0.045 + mouseX * 0.20;
        brain.rotation.x = mouseY * 0.08;
        particles.rotation.y = time * 0.01;
        particles.rotation.x = Math.sin(time * 0.12) * 0.04;
        lightA.position.x = Math.sin(time * 0.45) * 4;
        lightA.position.y = Math.cos(time * 0.65) * 3;
        nodes.scale.setScalar(1 + Math.sin(time * 2.5) * 0.025);
        brain.children.forEach((o, i) => { if (o.geometry?.type === "TorusGeometry") o.rotation.y = time * (0.05 + i * 0.015); });
        renderer.render(scene, camera);
    }
    animate();

    window.addEventListener("resize", () => {
        W = stage.clientWidth || 520; H = stage.clientHeight || 520;
        camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.setSize(W, H, false);
    });
}

/* ============================================================
   2. STATE MANAGER
   ============================================================ */
const State = { IDLE: "idle", LISTENING: "listening", THINKING: "thinking", SPEAKING: "speaking" };
let currentState = State.IDLE;

function setState(newState) {
    const stage = document.getElementById("brainStage");
    if (!stage) return;
    stage.classList.remove("listening", "thinking", "speaking");
    if (newState === State.LISTENING) stage.classList.add("listening");
    else if (newState === State.THINKING) stage.classList.add("thinking");
    else if (newState === State.SPEAKING) stage.classList.add("speaking");

    const label = document.querySelector(".listening-label");
    const phrase = document.querySelector(".listening-phrase");
    if (label && phrase) {
        if (newState === State.LISTENING) { label.textContent = "LISTENING"; phrase.textContent = "speak now..."; }
        else if (newState === State.THINKING) { label.textContent = "THINKING"; phrase.textContent = "..."; }
        else if (newState === State.SPEAKING) { label.textContent = "SPEAKING"; phrase.textContent = "RAONE"; }
        else { label.textContent = "LISTENING FOR :"; phrase.textContent = '"LANKESH"'; }
    }

    if (typeof setHologramMood === "function") {
        setHologramMood(newState);
    }

    currentState = newState;
}

/* ============================================================
   3. STATS
   ============================================================ */
async function fetchStats() {
    try {
        const r = await fetch("/stats");
        const s = await r.json();
        const cpu  = document.querySelector('[data-value="cpu"]');
        const ram  = document.querySelector('[data-value="ram"]');
        const gpu  = document.querySelector('[data-value="gpu"]');
        const temp = document.querySelector('[data-value="temp"]');
        const disk = document.querySelector('[data-value="disk"]');
        if (cpu)  cpu.innerHTML  = `${s.cpu}<small>%</small>`;
        if (ram)  ram.innerHTML  = `${s.ram}<small>%</small>`;
        if (gpu)  gpu.innerHTML  = `${s.gpu}<small>%</small>`;
        if (temp) temp.textContent = s.temp ? `${s.temp}°C` : "—";
        if (disk) disk.textContent = `${s.disk}%`;
        const subRam = document.querySelector('[data-sub="ram"]');
        if (subRam) subRam.textContent = `${s.ram_used_gb} / ${s.ram_total_gb} GB`;
    } catch (e) {}
}

/* ============================================================
   4. VOICE RECORDING & CONTINUOUS LOOP
   ============================================================ */
let mediaRecorder = null;
let audioChunks = [];
let audioContext = null;
let analyser = null;
let silenceStart = 0;
let hasSpoken = false;
let recordingActive = false;

const SILENCE_THRESHOLD = 0.08;
const SILENCE_DURATION = 2000;
const MAX_RECORDING_MS = 60000;

async function startListening() {
    if (recordingActive) return;
    recordingActive = true;
    audioChunks = [];
    hasSpoken = false;
    silenceStart = 0;
    setState(State.LISTENING);

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 512;
        const source = audioContext.createMediaStreamSource(stream);
        source.connect(analyser);

        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
        mediaRecorder.onstop = () => finishRecording(stream);
        mediaRecorder.start();
        monitorSilence(stream, Date.now());
    } catch (e) {
        console.error("[listen] mic error:", e);
        recordingActive = false;
        setState(State.IDLE);
    }
}

function monitorSilence(stream, startTime) {
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    if (rms > SILENCE_THRESHOLD) {
        hasSpoken = true;
        silenceStart = 0;
    } else if (hasSpoken) {
        if (silenceStart === 0) silenceStart = Date.now();
        else if (Date.now() - silenceStart > SILENCE_DURATION) {
            if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
            return;
        }
    }
    if (Date.now() - startTime > MAX_RECORDING_MS) {
        if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
        return;
    }
    if (mediaRecorder && mediaRecorder.state === "recording") {
        requestAnimationFrame(() => monitorSilence(stream, startTime));
    }
}

async function finishRecording(stream) {
    stream.getTracks().forEach((t) => t.stop());
    if (audioContext) { try { audioContext.close(); } catch (e) {} audioContext = null; }
    recordingActive = false;
    if (!hasSpoken) {
        setState(State.IDLE);
        if (isAwakeMode) setTimeout(() => startListening(), 500);
        return;
    }
    const blob = new Blob(audioChunks, { type: "audio/webm" });
    setState(State.THINKING);
    await transcribeAndChat(blob);
}

/* ============================================================
   5. TRANSCRIBE → CHAT → SPEAK → AUTO LISTEN AGAIN
   ============================================================ */
async function transcribeAndChat(audioBlob) {
    try {
        const form = new FormData();
        form.append("audio", audioBlob, "recording.webm");
        const listenRes = await fetch("/listen", { method: "POST", body: form });
        const listenData = await listenRes.json();
        const text = (listenData.text || "").trim();
        if (!text) {
            setState(State.IDLE);
            if (isAwakeMode) setTimeout(() => startListening(), 500);
            return;
        }

        const cleaned = text.toLowerCase().replace(/[.,!?]/g, "");
        if (STOP_WORDS.some(w => cleaned.includes(w))) {
            console.log("%c[WAKE] Stop command detected. Going to sleep.", "color:#ff5555;");
            isAwakeMode = false;
            setState(State.IDLE);
            const btn = document.getElementById("wakeToggle");
            if (btn) { btn.textContent = "● WAKE OFF"; btn.style.color = "#6272a4"; btn.style.borderColor = "#6272a4"; }
            return;
        }

        console.log("[RAONE] heard:", text);
        appendChat("user", text);

        const chatRes = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: text }),
        });
        const chatData = await chatRes.json();
        const reply = (chatData.reply || "").trim();
        if (!reply) {
            setState(State.IDLE);
            if (isAwakeMode) setTimeout(() => startListening(), 500);
            return;
        }
        console.log("[RAONE] reply:", reply);
        appendChat("ai", reply);

        if (typeof triggerRavanPulse === "function") triggerRavanPulse();
        setState(State.SPEAKING);
        fetch("/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: reply }),
        }).catch(() => {});

        const estimatedMs = Math.min(30000, 1500 + reply.length * 55);
        setTimeout(() => {
            if (currentState === State.SPEAKING) setState(State.IDLE);
            if (isAwakeMode) {
                console.log("%c[AWAKE] Continuing to listen...", "color:#50fa7b;");
                setTimeout(() => startListening(), 800);
            }
        }, estimatedMs);
    } catch (e) {
        console.error("[transcribeAndChat] error:", e);
        setState(State.IDLE);
        if (isAwakeMode) setTimeout(() => startListening(), 1000);
    }
}

/* ============================================================
   6. TEXT INPUT & MIC
   ============================================================ */
function initSparkle() {
    const sparkle = document.getElementById("sparkle");
    if (!sparkle) return;
    sparkle.addEventListener("click", () => {
        const text = prompt("Type your message to RAONE:");
        if (!text) return;
        sendTextMessage(text.trim());
    });
}

async function sendTextMessage(text) {
    if (!text) return;
    setState(State.THINKING);
    appendChat("user", text);
    try {
        const chatRes = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: text }),
        });
        const chatData = await chatRes.json();
        const reply = (chatData.reply || "").trim();
        if (!reply) { setState(State.IDLE); return; }
        appendChat("ai", reply);

        if (typeof triggerRavanPulse === "function") triggerRavanPulse();
        setState(State.SPEAKING);
        fetch("/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: reply }),
        }).catch(() => {});

        const estimatedMs = Math.min(30000, 1500 + reply.length * 55);
        setTimeout(() => { if (currentState === State.SPEAKING) setState(State.IDLE); }, estimatedMs);
    } catch (e) { setState(State.IDLE); }
}

function initMicButton() {
    const mic = document.getElementById("micBtn");
    if (!mic) return;
    mic.addEventListener("click", () => {
        if (recordingActive) {
            if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
            return;
        }
        startListening();
    });
}

/* ============================================================
   7. WAKE WORD
   ============================================================ */
let wakeWordActive = false;
let recognition = null;
let isAwakeMode = false;

const WAKE_WORDS = ["lankesh", "lankeshwar", "lanka", "aadesh", "adesh", "aadesha", "uttishth", "hey ravan", "ravan", "raone"];
const STOP_WORDS = ["so jao", "soja", "stop", "shant", "shanti", "band karo", "ruk jao", "chup", "sleep", "bye", "alvida"];

function startWakeWordDetection() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { alert("Browser does not support speech recognition."); return; }

    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-IN';

    recognition.onstart = () => {
        wakeWordActive = true;
        isAwakeMode = false;
        const btn = document.getElementById("wakeToggle");
        if (btn) { btn.textContent = "● WAKE ON"; btn.style.color = "#50fa7b"; btn.style.borderColor = "#50fa7b"; }
        console.log("%c[WAKE] Listening for: LANKESH / AADESH", "color:#50fa7b; font-weight:bold;");
    };

    recognition.onresult = (event) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
        }
        transcript = transcript.toLowerCase().trim();
        const cleaned = transcript.replace(/[.,!?]/g, "");
        console.log("[WAKE] Heard:", cleaned);

        if (STOP_WORDS.some(w => cleaned.includes(w))) {
            try { recognition.stop(); } catch(e) {}
            wakeWordActive = false;
            isAwakeMode = false;
            const btn = document.getElementById("wakeToggle");
            if (btn) { btn.textContent = "● WAKE OFF"; btn.style.color = "#6272a4"; btn.style.borderColor = "#6272a4"; }
            return;
        }

        const triggered = WAKE_WORDS.some(w => cleaned.includes(w));
        if (triggered && !isAwakeMode) {
            try { recognition.stop(); } catch(e) {}
            wakeWordActive = false;
            isAwakeMode = true;
            const btn = document.getElementById("wakeToggle");
            if (btn) { btn.textContent = "● AWAKE"; btn.style.color = "#00d9ff"; btn.style.borderColor = "#00d9ff"; }
            setTimeout(() => startListening(), 400);
        }
    };

    recognition.onerror = (event) => {
        if (event.error === "not-allowed") {
            alert("Microphone access denied.");
            stopWakeWordDetection();
        }
        if (event.error === "no-speech" && wakeWordActive) {
            setTimeout(() => { try { recognition.start(); } catch(e) {} }, 300);
        }
    };

    recognition.onend = () => {
        if (wakeWordActive) {
            setTimeout(() => { try { recognition.start(); } catch(e) {} }, 800);
        }
    };

    try { recognition.start(); } catch (e) {}
}

function stopWakeWordDetection() {
    wakeWordActive = false;
    isAwakeMode = false;
    if (recognition) { try { recognition.stop(); } catch(e) {} }
    const btn = document.getElementById("wakeToggle");
    if (btn) { btn.textContent = "● WAKE OFF"; btn.style.color = "#6272a4"; btn.style.borderColor = "#6272a4"; }
}

function initWakeToggle() {
    const btn = document.getElementById("wakeToggle");
    if (!btn) return;
    btn.onclick = () => {
        if (wakeWordActive || isAwakeMode) stopWakeWordDetection();
        else startWakeWordDetection();
    };
}

/* ============================================================
   8. CHAT / DOCK / TOOLS / TASKS / ACTIONS
   ============================================================ */
function appendChat(role, text) {
    const log = document.getElementById("chatLog");
    if (!log) return;
    const div = document.createElement("div");
    div.className = `chat-msg ${role}`;
    div.textContent = text;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
}

function initChatAndDock() {
    const drawer       = document.getElementById("chatDrawer");
    const input        = document.getElementById("chatInput");
    const sendBtn      = document.getElementById("chatSend");
    const closeChat    = document.getElementById("closeChat");
    const toolsModal   = document.getElementById("toolsModal");
    const closeTools   = document.getElementById("closeTools");
    const tasksModal   = document.getElementById("tasksModal");
    const closeTasks   = document.getElementById("closeTasks");
    const actionsModal = document.getElementById("actionsModal");
    const closeActions = document.getElementById("closeActions");

    if (closeChat)    closeChat.onclick    = () => drawer?.classList.add("hidden");
    if (closeTools)   closeTools.onclick   = () => toolsModal?.classList.add("hidden");
    if (closeTasks)   closeTasks.onclick   = () => tasksModal?.classList.add("hidden");
    if (closeActions) closeActions.onclick = () => actionsModal?.classList.add("hidden");

    async function runCommand(cmd) {
        if (!cmd) return;
        appendChat("user", cmd);
        try {
            const res = await fetch("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: cmd }),
            });
            const data = await res.json();
            const reply = (data.reply || "").trim();
            appendChat("ai", reply || "[no reply]");

            if (typeof triggerRavanPulse === "function") triggerRavanPulse();
            setState(State.SPEAKING);
            fetch("/speak", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: reply }),
            }).catch(() => {});

            const estimatedMs = Math.min(30000, 1500 + reply.length * 55);
            setTimeout(() => {
                if (currentState === State.SPEAKING) setState(State.IDLE);
            }, estimatedMs);
        } catch (e) {
            appendChat("system", "[error: " + e + "]");
        }
    }

    function sendChat() {
        const text = (input?.value || "").trim();
        if (!text) return;
        if (input) input.value = "";
        runCommand(text);
    }

    if (sendBtn) sendBtn.onclick = sendChat;
    if (input) input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); sendChat(); }
    });

    document.querySelectorAll("[data-dock]").forEach((el) => {
        el.addEventListener("click", () => {
            const action = el.dataset.dock;
            if (action === "chat") drawer?.classList.toggle("hidden");
            else if (action === "tools") toolsModal?.classList.toggle("hidden");
            else if (action === "tasks") tasksModal?.classList.toggle("hidden");
            else if (action === "actions") actionsModal?.classList.toggle("hidden");
            else if (action === "files") {
                runCommand("Open File Explorer");
                window.open("file:///C:/Users/Admin/Desktop/RAONE-HUD", "_blank");
            } else if (action === "apps") toolsModal?.classList.remove("hidden");
            else if (action === "desktop") window.open("https://www.google.com", "_blank");
        });
    });

    document.querySelectorAll(".tool-card").forEach((card) => {
        card.addEventListener("click", () => {
            const cmd = card.dataset.cmd;
            toolsModal?.classList.add("hidden");
            tasksModal?.classList.add("hidden");
            actionsModal?.classList.add("hidden");
            runCommand(cmd);
        });
    });

    document.querySelectorAll(".quick-card, .cmd-row").forEach((card) => {
        card.addEventListener("click", () => {
            const cmd = card.dataset.cmd;
            if (cmd) runCommand(cmd);
        });
    });
}

/* ============================================================
   9. BOOT
   ============================================================ */
window.addEventListener("DOMContentLoaded", () => {
    initRavanHologram();
    initMicButton();
    initSparkle();
    initWakeToggle();
    initChatAndDock();
    setState(State.IDLE);
    fetchStats();
    setInterval(fetchStats, 1000);
    console.log("%c[RAONE HUD] online", "color:#78c8ff; font-size:14px; font-weight:bold;");
});