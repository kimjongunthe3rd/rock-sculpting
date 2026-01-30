/**
 * Rock Carving Challenge - True 3D Edition with Three.js
 * Real 3D rendering with deformable geometry carving!
 */

class RockCarvingGame {
    constructor() {
        // Game state
        this.currentWord = '';
        this.chiselSize = 0.1;
        this.currentTool = 'chisel';
        this.currentMode = 'carve'; // 'carve' or 'rotate'
        this.isCarving = false;
        this.attempts = 3;


        // Three.js components
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.rock = null;
        this.originalGeometry = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        // Rotation state
        this.isDragging = false;
        this.previousMousePosition = { x: 0, y: 0 };
        this.targetRotation = { x: 0, y: 0 };

        // Undo system
        this.undoHistory = [];
        this.maxUndoSteps = 15;

        // Dynamic topology system for adaptive mesh refinement
        this.dynamicTopologyEnabled = true;
        this.minEdgeLength = 0.02;  // Minimum edge length before subdivision
        this.maxEdgeLength = 0.15;  // Maximum edge length before decimation
        this.subdivisionIterations = 2;  // Max subdivisions per carve
        this.bvh = null;  // Bounds volume hierarchy for fast spatial queries
        this.edgeMap = null;  // Maps edges to faces for topology operations

        // Initialize
        this.init();
    }

    init() {
        this.cacheDOM();
        this.bindEvents();
    }

    cacheDOM() {
        this.screens = {
            menu: document.getElementById('menu-screen'),
            word: document.getElementById('word-screen'),
            carving: document.getElementById('carving-screen'),
            transition: document.getElementById('transition-screen'),
            guessing: document.getElementById('guessing-screen'),
            result: document.getElementById('result-screen')
        };

        this.modal = document.getElementById('how-to-play-modal');
        this.carvingContainer = document.getElementById('carving-container');
        this.guessingContainer = document.getElementById('guessing-container');
        this.resultContainer = document.getElementById('result-container');

        this.buttons = {
            startCarving: document.getElementById('start-carving-btn'),
            howToPlay: document.getElementById('how-to-play-btn'),
            closeModal: document.getElementById('close-modal'),
            newWord: document.getElementById('new-word-btn'),
            startSculpting: document.getElementById('start-sculpting-btn'),
            resetRock: document.getElementById('reset-rock-btn'),
            reshape: document.getElementById('reshape-btn'),
            doneCarving: document.getElementById('done-carving-btn'),
            startGuessing: document.getElementById('start-guessing-btn'),
            submitGuess: document.getElementById('submit-guess-btn'),
            playAgain: document.getElementById('play-again-btn'),
            undo: document.getElementById('undo-btn')
        };

        this.wordCard = document.querySelector('.word-card');
        this.secretWord = document.getElementById('secret-word');
        this.currentWordDisplay = document.getElementById('current-word');
        this.modeIndicator = document.getElementById('mode-indicator');

        this.chiselButtons = document.querySelectorAll('.chisel-btn');
        this.toolButtons = document.querySelectorAll('.tool-btn');
        this.modeButtons = document.querySelectorAll('.mode-buttons .tool-btn');



        this.guessInput = document.getElementById('guess-input');
        this.guessFeedback = document.getElementById('guess-feedback');
        this.attemptsCount = document.getElementById('attempts-count');

        this.resultIcon = document.getElementById('result-icon');
        this.resultTitle = document.getElementById('result-title');
        this.resultMessage = document.getElementById('result-message');
        this.revealWord = document.getElementById('reveal-word');
    }

    bindEvents() {
        this.buttons.startCarving.addEventListener('click', () => this.startGame());
        this.buttons.howToPlay.addEventListener('click', () => this.showModal());
        this.buttons.closeModal.addEventListener('click', () => this.hideModal());
        this.modal.addEventListener('click', (e) => { if (e.target === this.modal) this.hideModal(); });

        this.wordCard.addEventListener('click', () => this.revealSecretWord());
        this.buttons.newWord.addEventListener('click', () => this.generateNewWord());
        this.buttons.startSculpting.addEventListener('click', () => this.startCarving());

        this.buttons.resetRock.addEventListener('click', () => this.resetRock());
        this.buttons.doneCarving.addEventListener('click', () => this.finishCarving());
        if (this.buttons.undo) this.buttons.undo.addEventListener('click', () => this.undo());
        if (this.buttons.reshape) this.buttons.reshape.addEventListener('click', () => this.reshapeSculpture());

        this.chiselButtons.forEach(btn => btn.addEventListener('click', (e) => this.setChiselSize(e)));
        this.toolButtons.forEach(btn => {
            if (!btn.dataset.mode) {
                btn.addEventListener('click', (e) => this.setTool(e));
            }
        });
        this.modeButtons.forEach(btn => btn.addEventListener('click', (e) => this.setMode(e)));

        this.buttons.startGuessing.addEventListener('click', () => this.startGuessing());
        this.buttons.submitGuess.addEventListener('click', () => this.submitGuess());
        this.guessInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') this.submitGuess(); });
        this.buttons.playAgain.addEventListener('click', () => this.resetGame());

        window.addEventListener('resize', () => this.handleResize());
    }

    // ==================== THREE.JS SETUP ====================

    initThreeJS(container, isInteractive = true) {
        const width = container.clientWidth;
        const height = container.clientHeight - 60; // Account for instructions

        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1512);

        // Camera
        this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        this.camera.position.set(0, 0, 4);

        // Renderer with enhanced quality settings
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio); // Use full device pixel ratio for sharpness
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        // Enhanced color and tone mapping for realism
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
        this.renderer.outputEncoding = THREE.sRGBEncoding;

        // Clear any existing canvas
        const existingCanvas = container.querySelector('canvas');
        if (existingCanvas) existingCanvas.remove();

        container.insertBefore(this.renderer.domElement, container.firstChild);

        // Lighting
        this.setupLighting();

        // Create rock
        this.createRock();

        // Ground shadow
        this.createGroundPlane();

        // Setup controls
        if (isInteractive) {
            this.setupControls(container);
        } else {
            this.setupViewControls(container);
        }

        // Start render loop
        this.animate();
    }

    setupLighting() {
        // Hemisphere light for natural ambient lighting (sky + ground)
        const hemiLight = new THREE.HemisphereLight(0xffeeb1, 0x080820, 0.6);
        this.scene.add(hemiLight);

        // Main key light - warm sunlight
        const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.4);
        keyLight.position.set(6, 10, 8);
        keyLight.castShadow = true;

        // Higher quality shadows
        keyLight.shadow.mapSize.width = 4096;
        keyLight.shadow.mapSize.height = 4096;
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 50;
        keyLight.shadow.camera.left = -6;
        keyLight.shadow.camera.right = 6;
        keyLight.shadow.camera.top = 6;
        keyLight.shadow.camera.bottom = -6;
        keyLight.shadow.bias = -0.0001;
        keyLight.shadow.radius = 2; // Softer shadows
        this.scene.add(keyLight);

        // Fill light - cooler, softer
        const fillLight = new THREE.DirectionalLight(0xb0c4de, 0.4);
        fillLight.position.set(-6, 4, -6);
        this.scene.add(fillLight);

        // Rim light - subtle edge highlighting
        const rimLight = new THREE.DirectionalLight(0xffe4b5, 0.5);
        rimLight.position.set(0, -3, -8);
        this.scene.add(rimLight);

        // Additional ambient for overall brightness
        const ambient = new THREE.AmbientLight(0xffffff, 0.2);
        this.scene.add(ambient);
    }

    createRock() {
        // Create irregular rock geometry with much higher subdivision for detailed carving
        // Level 9 = ~20,480 vertices (4x more than level 7)
        const baseGeometry = new THREE.IcosahedronGeometry(1.2, 9);

        // Clone for original reference
        this.originalGeometry = baseGeometry.clone();

        // Apply improved noise to vertices for natural rocky appearance
        const positions = baseGeometry.attributes.position;
        const vertex = new THREE.Vector3();

        // Add color attribute for realistic rock variation (granite-like)
        const colors = new Float32Array(positions.count * 3);
        const color = new THREE.Color();

        // Base rock colors for realistic granite/sandstone look
        const baseColors = [
            new THREE.Color(0x8b7355), // Tan/brown
            new THREE.Color(0x9a8a7a), // Light stone
            new THREE.Color(0x7a6a5a), // Dark stone
            new THREE.Color(0xa09080), // Grey-brown
            new THREE.Color(0x6b5b4b), // Dark brown
        ];

        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);

            // Multi-octave noise for natural rocky surface
            const noise1 = this.improvedNoise3D(vertex.x * 1.5, vertex.y * 1.5, vertex.z * 1.5) * 0.12;
            const noise2 = this.improvedNoise3D(vertex.x * 3.5, vertex.y * 3.5, vertex.z * 3.5) * 0.06;
            const noise3 = this.improvedNoise3D(vertex.x * 7, vertex.y * 7, vertex.z * 7) * 0.025;
            const noise4 = this.improvedNoise3D(vertex.x * 14, vertex.y * 14, vertex.z * 14) * 0.01;

            const totalNoise = 1 + noise1 + noise2 + noise3 + noise4;
            vertex.multiplyScalar(totalNoise);

            positions.setXYZ(i, vertex.x, vertex.y, vertex.z);

            // Create realistic rock color with mineral-like variation
            const colorNoise = this.improvedNoise3D(vertex.x * 5, vertex.y * 5, vertex.z * 5);
            const colorIndex = Math.floor((colorNoise + 1) * 0.5 * (baseColors.length - 0.01));
            const baseColor = baseColors[Math.max(0, Math.min(colorIndex, baseColors.length - 1))];

            // Add subtle veining and spots
            const veinNoise = this.improvedNoise3D(vertex.x * 20, vertex.y * 20, vertex.z * 20);
            const spotNoise = this.improvedNoise3D(vertex.x * 40, vertex.y * 40, vertex.z * 40);

            color.copy(baseColor);
            // Darken veins
            if (veinNoise > 0.6) {
                color.multiplyScalar(0.7);
            }
            // Light mineral spots
            if (spotNoise > 0.8) {
                color.lerp(new THREE.Color(0xccbbaa), 0.3);
            }
            // Overall variation
            const brightness = 0.85 + (noise1 + 1) * 0.15;
            color.multiplyScalar(brightness);

            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }

        baseGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        baseGeometry.computeVertexNormals();

        // Enhanced rock material - more realistic stone appearance
        const rockMaterial = new THREE.MeshStandardMaterial({
            color: 0xb0a090,
            roughness: 0.95,
            metalness: 0.0,
            flatShading: false,
            vertexColors: true,
            envMapIntensity: 0.15,
        });

        this.rock = new THREE.Mesh(baseGeometry, rockMaterial);
        this.rock.castShadow = true;
        this.rock.receiveShadow = true;
        this.scene.add(this.rock);

        // Initialize debris particle system
        this.initDebrisSystem();

        // Store original positions for undo
        this.saveGeometryState();
    }

    // Initialize the rock debris particle system
    initDebrisSystem() {
        this.debrisParticles = [];
        this.maxDebrisParticles = 200;

        // Create debris geometry - small rock chunks
        this.debrisGeometries = [
            new THREE.TetrahedronGeometry(0.02, 0),
            new THREE.OctahedronGeometry(0.015, 0),
            new THREE.IcosahedronGeometry(0.012, 0),
        ];

        // Debris material - matches rock color
        this.debrisMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b7355,
            roughness: 0.9,
            metalness: 0.0,
            flatShading: true,
        });
    }

    // Spawn debris particles at carve point
    spawnDebris(worldPoint, normal, intensity = 1.0) {
        const numParticles = Math.floor(5 + Math.random() * 10 * intensity);

        for (let i = 0; i < numParticles && this.debrisParticles.length < this.maxDebrisParticles; i++) {
            // Random geometry
            const geo = this.debrisGeometries[Math.floor(Math.random() * this.debrisGeometries.length)];

            // Vary the color slightly
            const mat = this.debrisMaterial.clone();
            const colorVariation = 0.8 + Math.random() * 0.4;
            mat.color.setHex(0x8b7355);
            mat.color.multiplyScalar(colorVariation);

            const particle = new THREE.Mesh(geo, mat);

            // Position at carve point with slight randomness
            particle.position.copy(worldPoint);
            particle.position.x += (Math.random() - 0.5) * 0.05;
            particle.position.y += (Math.random() - 0.5) * 0.05;
            particle.position.z += (Math.random() - 0.5) * 0.05;

            // Random rotation
            particle.rotation.set(
                Math.random() * Math.PI * 2,
                Math.random() * Math.PI * 2,
                Math.random() * Math.PI * 2
            );

            // Velocity - spray outward from surface along normal + random
            const speed = 0.02 + Math.random() * 0.04;
            particle.userData.velocity = new THREE.Vector3(
                normal.x * speed + (Math.random() - 0.5) * 0.03,
                normal.y * speed + (Math.random() - 0.5) * 0.03 + 0.02, // slight upward bias
                normal.z * speed + (Math.random() - 0.5) * 0.03
            );

            // Angular velocity for tumbling
            particle.userData.angularVelocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3
            );

            // Lifetime
            particle.userData.life = 1.0;
            particle.userData.decay = 0.015 + Math.random() * 0.01;

            // Scale variation
            const scale = 0.5 + Math.random() * 1.0;
            particle.scale.setScalar(scale);

            particle.castShadow = true;
            this.scene.add(particle);
            this.debrisParticles.push(particle);
        }
    }

    // Update debris particles each frame
    updateDebris() {
        const gravity = -0.001;

        for (let i = this.debrisParticles.length - 1; i >= 0; i--) {
            const particle = this.debrisParticles[i];

            // Apply velocity
            particle.position.add(particle.userData.velocity);

            // Apply gravity
            particle.userData.velocity.y += gravity;

            // Apply rotation
            particle.rotation.x += particle.userData.angularVelocity.x;
            particle.rotation.y += particle.userData.angularVelocity.y;
            particle.rotation.z += particle.userData.angularVelocity.z;

            // Decay lifetime
            particle.userData.life -= particle.userData.decay;

            // Fade out
            particle.material.opacity = particle.userData.life;
            particle.material.transparent = true;

            // Shrink as it fades
            const shrink = Math.max(0.1, particle.userData.life);
            particle.scale.setScalar(particle.scale.x * 0.98);

            // Remove dead particles
            if (particle.userData.life <= 0 || particle.position.y < -3) {
                this.scene.remove(particle);
                particle.geometry.dispose();
                particle.material.dispose();
                this.debrisParticles.splice(i, 1);
            }
        }
    }

    // Improved 3D noise function with smoother interpolation (Perlin-like)
    improvedNoise3D(x, y, z) {
        // Use multiple sine waves with different frequencies for better randomness
        const n1 = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
        const n2 = Math.sin(x * 93.989 + y * 67.345 + z * 11.135) * 27183.1828;
        const n3 = Math.sin(x * 53.123 + y * 41.876 + z * 97.531) * 31415.9265;

        // Combine and smooth
        const combined = (n1 + n2 + n3) / 3;
        const fract = combined - Math.floor(combined);

        // Smooth interpolation (smoothstep)
        const smooth = fract * fract * (3 - 2 * fract);
        return smooth * 2 - 1; // Map to -1 to 1
    }

    // Keep old noise function for compatibility
    noise3D(x, y, z) {
        const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
        return (n - Math.floor(n)) * 2 - 1;
    }

    createGroundPlane() {
        const groundGeometry = new THREE.PlaneGeometry(10, 10);
        const groundMaterial = new THREE.ShadowMaterial({ opacity: 0.3 });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -1.8;
        ground.receiveShadow = true;
        this.scene.add(ground);
    }

    setupControls(container) {
        const canvas = this.renderer.domElement;

        // Mouse events
        canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        canvas.addEventListener('mouseup', () => this.onMouseUp());
        canvas.addEventListener('mouseleave', () => this.onMouseUp());
        canvas.addEventListener('wheel', (e) => this.onWheel(e));

        // Touch events
        canvas.addEventListener('touchstart', (e) => this.onTouchStart(e));
        canvas.addEventListener('touchmove', (e) => this.onTouchMove(e));
        canvas.addEventListener('touchend', () => this.onTouchEnd());

        // Context menu (right-click)
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    setupViewControls(container) {
        const canvas = this.renderer.domElement;

        // View-only rotation
        canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.previousMousePosition = { x: e.clientX, y: e.clientY };
        });

        canvas.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const deltaX = e.clientX - this.previousMousePosition.x;
            const deltaY = e.clientY - this.previousMousePosition.y;

            this.rock.rotation.y += deltaX * 0.01;
            this.rock.rotation.x += deltaY * 0.01;

            this.previousMousePosition = { x: e.clientX, y: e.clientY };
        });

        canvas.addEventListener('mouseup', () => { this.isDragging = false; });
        canvas.addEventListener('mouseleave', () => { this.isDragging = false; });
        canvas.addEventListener('wheel', (e) => this.onWheel(e));
    }

    onMouseDown(e) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        if (e.button === 2 || this.currentMode === 'rotate') {
            // Right click or rotate mode - start rotation
            this.isDragging = true;
            this.previousMousePosition = { x: e.clientX, y: e.clientY };
        } else if (e.button === 0 && this.currentMode === 'carve') {
            // Left click in carve mode - carve
            this.isCarving = true;
            this.carveAtMouse();
        }
    }

    onMouseMove(e) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        if (this.isDragging) {
            const deltaX = e.clientX - this.previousMousePosition.x;
            const deltaY = e.clientY - this.previousMousePosition.y;

            this.rock.rotation.y += deltaX * 0.01;
            this.rock.rotation.x += deltaY * 0.01;

            this.previousMousePosition = { x: e.clientX, y: e.clientY };
        } else if (this.isCarving) {
            this.carveAtMouse();
        }
    }

    onMouseUp() {
        if (this.isCarving) {
            this.saveGeometryState();
        }
        this.isDragging = false;
        this.isCarving = false;
    }

    onWheel(e) {
        e.preventDefault();
        this.camera.position.z = Math.max(2, Math.min(8, this.camera.position.z + e.deltaY * 0.01));
    }

    onTouchStart(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = this.renderer.domElement.getBoundingClientRect();
            this.mouse.x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;

            if (this.currentMode === 'carve') {
                this.isCarving = true;
                this.carveAtMouse();
            } else {
                this.isDragging = true;
                this.previousMousePosition = { x: touch.clientX, y: touch.clientY };
            }
        } else if (e.touches.length === 2) {
            this.isDragging = true;
            this.isCarving = false;
            const touch = e.touches[0];
            this.previousMousePosition = { x: touch.clientX, y: touch.clientY };
        }
    }

    onTouchMove(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = this.renderer.domElement.getBoundingClientRect();
            this.mouse.x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;

            if (this.isDragging) {
                const deltaX = touch.clientX - this.previousMousePosition.x;
                const deltaY = touch.clientY - this.previousMousePosition.y;
                this.rock.rotation.y += deltaX * 0.01;
                this.rock.rotation.x += deltaY * 0.01;
                this.previousMousePosition = { x: touch.clientX, y: touch.clientY };
            } else if (this.isCarving) {
                this.carveAtMouse();
            }
        } else if (e.touches.length === 2) {
            const touch = e.touches[0];
            const deltaX = touch.clientX - this.previousMousePosition.x;
            const deltaY = touch.clientY - this.previousMousePosition.y;
            this.rock.rotation.y += deltaX * 0.01;
            this.rock.rotation.x += deltaY * 0.01;
            this.previousMousePosition = { x: touch.clientX, y: touch.clientY };
        }
    }

    onTouchEnd() {
        if (this.isCarving) {
            this.saveGeometryState();
        }
        this.isDragging = false;
        this.isCarving = false;
    }

    // ==================== CARVING SYSTEM ====================

    carveAtMouse() {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.rock);

        if (intersects.length > 0) {
            const hit = intersects[0];
            if (this.currentTool === 'saw') {
                this.carveWithSaw(hit.point, hit.face);
            } else {
                this.carveAtPoint(hit.point, hit.face);
            }
        }
    }

    carveAtPoint(point, face) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();

        // Transform point to local space
        const localPoint = point.clone();
        this.rock.worldToLocal(localPoint);

        // Get the face normal in local space - THIS is the direction to carve
        // This makes the carving follow the surface angle instead of pushing toward center
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(this.rock.matrixWorld);
        const carveDirection = face.normal.clone().applyMatrix3(normalMatrix.invert()).normalize();

        // Determine carve parameters based on tool
        let radius = this.chiselSize;
        let depth = this.chiselSize * 0.25; // Slightly reduced for control
        let randomness = 0;
        let smoothness = 2.5;

        switch (this.currentTool) {
            case 'hammer':
                radius *= 1.8;
                depth *= 1.5;
                randomness = 0.1;
                smoothness = 2;
                break;
            case 'drill':
                radius *= 0.4;
                depth *= 2.5;
                smoothness = 3;
                break;
            case 'saw':
                // Saw uses plane-based cutting, handled in carveWithSaw()
                return;
            case 'chisel':
            default:
                randomness = 0.05;
                smoothness = 2.5;
                break;
        }

        // Modify ONLY vertices within radius - NO global smoothing
        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);

            const distance = vertex.distanceTo(localPoint);

            if (distance < radius) {
                // Smooth cubic falloff for natural-looking carving
                const t = distance / radius;
                const falloff = 1 - (3 * t * t - 2 * t * t * t); // Smoothstep
                const power = Math.pow(falloff, smoothness);

                // Apply subtle randomness for natural variation
                const noise = 1 + (this.noise3D(vertex.x * 10, vertex.y * 10, vertex.z * 10) * randomness);

                // Push vertex along the FACE NORMAL direction (into the surface)
                // This preserves the rock's shape - it carves "inward" from where you click
                const displacement = depth * power * noise;
                vertex.sub(carveDirection.clone().multiplyScalar(displacement));

                positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();

        // Spawn debris particles at carve point
        if (this.debrisParticles) {
            // Get world-space normal for debris direction
            const worldNormal = face.normal.clone();
            this.spawnDebris(point, worldNormal, radius * 5);
        }

        // Gentle LOCAL smoothing - only affects the carved area, not the whole rock
        // Small radius (1.2x carve area), minimal iterations, low strength
        this.smoothVertices(localPoint, radius * 1.2, 1, 0.2);
    }

    carveWithSaw(point, face) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();

        // Transform point to local space
        const localPoint = point.clone();
        this.rock.worldToLocal(localPoint);

        // Get the face normal in local space for the cutting plane
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(this.rock.matrixWorld);
        const localNormal = face.normal.clone().applyMatrix3(normalMatrix.invert());

        // Cutting depth and edge softness
        const cutDepth = this.chiselSize * 0.8;
        const edgeSoftness = this.chiselSize * 0.3; // Smooth edge transition

        // For each vertex, if it's on the "cut" side of the plane, push it inward
        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);

            // Calculate signed distance from vertex to cutting plane
            const toVertex = vertex.clone().sub(localPoint);
            const signedDistance = toVertex.dot(localNormal);

            // If vertex is on the "outside" of the cut plane (positive side)
            if (signedDistance > -edgeSoftness) {
                // Calculate how much to push this vertex
                let pushAmount;
                if (signedDistance > edgeSoftness) {
                    // Fully in the cut zone - push by full amount
                    pushAmount = cutDepth;
                } else {
                    // In the soft edge zone - smooth transition
                    const t = (signedDistance + edgeSoftness) / (2 * edgeSoftness);
                    pushAmount = cutDepth * this.smoothstep(t);
                }

                // Push vertex along the inverse of the cut normal (into the rock)
                vertex.sub(localNormal.clone().multiplyScalar(pushAmount));

                positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();

        // Spawn debris particles at cut point
        if (this.debrisParticles) {
            const worldNormal = face.normal.clone();
            this.spawnDebris(point, worldNormal, 1.5);
        }
    }

    // Smoothstep helper for smooth transitions
    smoothstep(t) {
        t = Math.max(0, Math.min(1, t));
        return t * t * (3 - 2 * t);
    }

    // Build vertex neighbor map for Laplacian smoothing
    buildVertexNeighborMap(geometry) {
        const positions = geometry.attributes.position;
        const neighborMap = new Map();

        // Initialize empty sets for each vertex
        for (let i = 0; i < positions.count; i++) {
            neighborMap.set(i, new Set());
        }

        // Use the index to find connected vertices (faces share edges)
        if (geometry.index) {
            const indices = geometry.index.array;
            for (let i = 0; i < indices.length; i += 3) {
                const a = indices[i];
                const b = indices[i + 1];
                const c = indices[i + 2];

                // Each vertex in a triangle is a neighbor to the other two
                neighborMap.get(a).add(b);
                neighborMap.get(a).add(c);
                neighborMap.get(b).add(a);
                neighborMap.get(b).add(c);
                neighborMap.get(c).add(a);
                neighborMap.get(c).add(b);
            }
        } else {
            // Non-indexed geometry: every 3 consecutive vertices form a triangle
            console.log('Building neighbor map for non-indexed geometry...');
            for (let i = 0; i < positions.count; i += 3) {
                const a = i;
                const b = i + 1;
                const c = i + 2;

                if (b < positions.count && c < positions.count) {
                    neighborMap.get(a).add(b);
                    neighborMap.get(a).add(c);
                    neighborMap.get(b).add(a);
                    neighborMap.get(b).add(c);
                    neighborMap.get(c).add(a);
                    neighborMap.get(c).add(b);
                }
            }

            // For non-indexed geometry, also find vertices at the same position
            // (shared vertices that should be neighbors)
            const vertex = new THREE.Vector3();
            const other = new THREE.Vector3();
            const tolerance = 0.0001;

            for (let i = 0; i < positions.count; i++) {
                vertex.fromBufferAttribute(positions, i);

                // Check nearby vertices (this is O(n²) but necessary for non-indexed)
                for (let j = i + 1; j < positions.count; j++) {
                    other.fromBufferAttribute(positions, j);

                    if (vertex.distanceTo(other) < tolerance) {
                        // Same position - copy neighbors
                        const neighborsI = neighborMap.get(i);
                        const neighborsJ = neighborMap.get(j);

                        for (const n of neighborsI) {
                            if (n !== j) neighborsJ.add(n);
                        }
                        for (const n of neighborsJ) {
                            if (n !== i) neighborsI.add(n);
                        }
                    }
                }
            }
        }

        console.log(`Neighbor map built: ${neighborMap.size} vertices`);
        return neighborMap;
    }

    // Apply Laplacian smoothing to vertices within a region
    smoothVertices(centerPoint, radius, iterations = 2, strength = 0.5) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();
        const neighbor = new THREE.Vector3();

        // Build neighbor map if not cached
        if (!this.vertexNeighborMap) {
            this.vertexNeighborMap = this.buildVertexNeighborMap(geometry);
        }

        // Find vertices within the smoothing radius
        const verticesToSmooth = [];
        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);
            const distance = vertex.distanceTo(centerPoint);

            if (distance < radius) {
                // Use smoothstep for gradual falloff - no harsh edges
                const t = distance / radius;
                const smoothWeight = 1 - (t * t * (3 - 2 * t)); // Smoothstep falloff
                verticesToSmooth.push({
                    index: i,
                    distance: distance,
                    weight: smoothWeight
                });
            }
        }

        // Apply Laplacian smoothing iterations
        for (let iter = 0; iter < iterations; iter++) {
            // Store new positions temporarily
            const newPositions = [];

            for (const vertexInfo of verticesToSmooth) {
                const i = vertexInfo.index;
                vertex.fromBufferAttribute(positions, i);

                // Get neighbors
                const neighbors = this.vertexNeighborMap.get(i);
                if (!neighbors || neighbors.size === 0) {
                    newPositions.push(vertex.clone());
                    continue;
                }

                // Calculate average position of neighbors
                const avgPosition = new THREE.Vector3();
                let count = 0;

                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    avgPosition.add(neighbor);
                    count++;
                }

                if (count > 0) {
                    avgPosition.divideScalar(count);

                    // Blend between original and averaged position
                    // Use weighted strength based on distance from carve center
                    const blendFactor = strength * vertexInfo.weight;
                    const smoothed = vertex.clone().lerp(avgPosition, blendFactor);
                    newPositions.push(smoothed);
                } else {
                    newPositions.push(vertex.clone());
                }
            }

            // Apply new positions
            for (let j = 0; j < verticesToSmooth.length; j++) {
                const i = verticesToSmooth[j].index;
                const pos = newPositions[j];
                positions.setXYZ(i, pos.x, pos.y, pos.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();
    }

    // Global smoothing - smooth the ENTIRE mesh to eliminate all spikes
    globalSmooth(iterations = 2, strength = 0.3) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();
        const neighbor = new THREE.Vector3();

        // Build neighbor map if needed
        if (!this.vertexNeighborMap) {
            this.vertexNeighborMap = this.buildVertexNeighborMap(geometry);
        }

        for (let iter = 0; iter < iterations; iter++) {
            const newPositions = [];

            for (let i = 0; i < positions.count; i++) {
                vertex.fromBufferAttribute(positions, i);

                const neighbors = this.vertexNeighborMap.get(i);
                if (!neighbors || neighbors.size === 0) {
                    newPositions.push(vertex.clone());
                    continue;
                }

                // Calculate average position of neighbors
                const avgPosition = new THREE.Vector3();
                let count = 0;

                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    avgPosition.add(neighbor);
                    count++;
                }

                if (count > 0) {
                    avgPosition.divideScalar(count);
                    const smoothed = vertex.clone().lerp(avgPosition, strength);
                    newPositions.push(smoothed);
                } else {
                    newPositions.push(vertex.clone());
                }
            }

            // Apply new positions
            for (let i = 0; i < positions.count; i++) {
                const pos = newPositions[i];
                positions.setXYZ(i, pos.x, pos.y, pos.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();
    }

    // Uniform edge relaxation - moves vertices to equalize edge lengths
    // This creates more evenly distributed triangles
    uniformRemesh(iterations = 2, relaxStrength = 0.2) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();
        const neighbor = new THREE.Vector3();

        // Build neighbor map if needed
        if (!this.vertexNeighborMap) {
            this.vertexNeighborMap = this.buildVertexNeighborMap(geometry);
        }

        // Calculate target edge length (average of all edges)
        let totalEdgeLength = 0;
        let edgeCount = 0;

        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);
            const neighbors = this.vertexNeighborMap.get(i);

            if (neighbors) {
                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    totalEdgeLength += vertex.distanceTo(neighbor);
                    edgeCount++;
                }
            }
        }

        const targetLength = totalEdgeLength / edgeCount;

        // Relaxation iterations
        for (let iter = 0; iter < iterations; iter++) {
            const newPositions = [];

            for (let i = 0; i < positions.count; i++) {
                vertex.fromBufferAttribute(positions, i);
                const neighbors = this.vertexNeighborMap.get(i);

                if (!neighbors || neighbors.size === 0) {
                    newPositions.push(vertex.clone());
                    continue;
                }

                // Calculate displacement to equalize edge lengths
                const displacement = new THREE.Vector3();

                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    const edge = neighbor.clone().sub(vertex);
                    const currentLength = edge.length();

                    if (currentLength > 0.001) {
                        // Calculate how much to adjust
                        const diff = (currentLength - targetLength) / currentLength;
                        displacement.add(edge.multiplyScalar(diff * relaxStrength));
                    }
                }

                displacement.divideScalar(neighbors.size);
                const newPos = vertex.clone().add(displacement);
                newPositions.push(newPos);
            }

            // Apply new positions
            for (let i = 0; i < positions.count; i++) {
                const pos = newPositions[i];
                positions.setXYZ(i, pos.x, pos.y, pos.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();
    }

    // Combined post-edit processing - call this after every carve
    // Now uses LOCALIZED smoothing to prevent spherification
    postEditProcess(centerPoint, radius) {
        if (!centerPoint || !radius) {
            // Fallback: skip smoothing if no point provided
            return;
        }

        // Smooth only the carved area with a slightly larger radius for blend
        const smoothRadius = radius * 2.5; // Smooth a bit beyond the carve area for clean edges

        // 1. Local smooth to eliminate spikes only in carved area
        this.smoothVertices(centerPoint, smoothRadius, 2, 0.4);

        // 2. Gentle local relax for even triangles in carved area only
        this.localRelaxEdges(centerPoint, smoothRadius, 1, 0.1);

        // 3. Final local smooth pass
        this.smoothVertices(centerPoint, smoothRadius, 1, 0.25);
    }

    // Local edge relaxation - only affects vertices within radius
    localRelaxEdges(centerPoint, radius, iterations = 1, relaxStrength = 0.1) {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const vertex = new THREE.Vector3();
        const neighbor = new THREE.Vector3();

        // Build neighbor map if needed
        if (!this.vertexNeighborMap) {
            this.vertexNeighborMap = this.buildVertexNeighborMap(geometry);
        }

        // Find vertices within radius
        const verticesToRelax = [];
        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);
            const distance = vertex.distanceTo(centerPoint);
            if (distance < radius) {
                const t = distance / radius;
                const weight = 1 - (t * t * (3 - 2 * t)); // Smoothstep falloff
                verticesToRelax.push({ index: i, weight: weight });
            }
        }

        // Calculate local average edge length
        let totalEdgeLength = 0;
        let edgeCount = 0;
        for (const vInfo of verticesToRelax) {
            vertex.fromBufferAttribute(positions, vInfo.index);
            const neighbors = this.vertexNeighborMap.get(vInfo.index);
            if (neighbors) {
                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    totalEdgeLength += vertex.distanceTo(neighbor);
                    edgeCount++;
                }
            }
        }
        if (edgeCount === 0) return;
        const targetLength = totalEdgeLength / edgeCount;

        // Relaxation iterations
        for (let iter = 0; iter < iterations; iter++) {
            const newPositions = [];

            for (const vInfo of verticesToRelax) {
                const i = vInfo.index;
                vertex.fromBufferAttribute(positions, i);
                const neighbors = this.vertexNeighborMap.get(i);

                if (!neighbors || neighbors.size === 0) {
                    newPositions.push(vertex.clone());
                    continue;
                }

                const displacement = new THREE.Vector3();
                for (const neighborIndex of neighbors) {
                    neighbor.fromBufferAttribute(positions, neighborIndex);
                    const edge = neighbor.clone().sub(vertex);
                    const currentLength = edge.length();
                    if (currentLength > 0.001) {
                        const diff = (currentLength - targetLength) / currentLength;
                        displacement.add(edge.multiplyScalar(diff * relaxStrength * vInfo.weight));
                    }
                }

                displacement.divideScalar(neighbors.size);
                const newPos = vertex.clone().add(displacement);
                newPositions.push(newPos);
            }

            // Apply new positions
            for (let j = 0; j < verticesToRelax.length; j++) {
                const pos = newPositions[j];
                const i = verticesToRelax[j].index;
                positions.setXYZ(i, pos.x, pos.y, pos.z);
            }
        }

        positions.needsUpdate = true;
        geometry.computeVertexNormals();
    }

    // Reshape the entire sculpture - aggressive smoothing to look like carved stone
    // This preserves the overall shape while making it look professionally sculpted
    reshapeSculpture() {
        console.log('Reshaping sculpture...');

        if (!this.rock || !this.rock.geometry) {
            console.error('No rock geometry found');
            return;
        }

        // Save state for undo
        this.saveGeometryState();

        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;

        // FORCE rebuild the neighbor map from current geometry
        console.log('Building neighbor map...');
        this.vertexNeighborMap = this.buildVertexNeighborMap(geometry);

        const vertexCount = positions.count;
        console.log(`Processing ${vertexCount} vertices...`);

        // VERY aggressive multi-pass smoothing
        const totalPasses = 20;  // Many passes for visible effect
        const strength = 0.5;    // Strong smoothing

        for (let pass = 0; pass < totalPasses; pass++) {
            const vertex = new THREE.Vector3();
            const neighbor = new THREE.Vector3();
            const newPositions = [];

            for (let i = 0; i < vertexCount; i++) {
                vertex.fromBufferAttribute(positions, i);

                const neighbors = this.vertexNeighborMap.get(i);
                if (!neighbors || neighbors.size === 0) {
                    newPositions.push(vertex.clone());
                    continue;
                }

                // Calculate average of neighbors
                const avg = new THREE.Vector3();
                for (const ni of neighbors) {
                    neighbor.fromBufferAttribute(positions, ni);
                    avg.add(neighbor);
                }
                avg.divideScalar(neighbors.size);

                // Blend toward average
                const smoothed = vertex.clone().lerp(avg, strength);
                newPositions.push(smoothed);
            }

            // Apply all new positions
            for (let i = 0; i < vertexCount; i++) {
                const p = newPositions[i];
                positions.setXYZ(i, p.x, p.y, p.z);
            }

            if (pass % 5 === 0) {
                console.log(`Smoothing pass ${pass + 1}/${totalPasses}...`);
            }
        }

        // Mark geometry as updated
        positions.needsUpdate = true;
        geometry.computeVertexNormals();

        // Update colors
        this.updateVertexColors();

        console.log('Reshape complete! The sculpture is now smooth.');
    }

    // Update vertex colors after reshape to maintain consistent appearance
    updateVertexColors() {
        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const colors = geometry.attributes.color;

        if (!colors) return;

        const vertex = new THREE.Vector3();
        const color = new THREE.Color();

        for (let i = 0; i < positions.count; i++) {
            vertex.fromBufferAttribute(positions, i);

            // Use position-based color variation for natural look
            const noise = this.improvedNoise3D(vertex.x * 2, vertex.y * 2, vertex.z * 2);
            const colorVariation = 0.85 + (noise + 1) * 0.15;

            color.setHex(0x8b7355);
            color.multiplyScalar(colorVariation);

            colors.setXYZ(i, color.r, color.g, color.b);
        }

        colors.needsUpdate = true;
    }

    // ==================== DYNAMIC TOPOLOGY SYSTEM ====================

    // Build edge map from indexed geometry for topology operations
    buildEdgeMap(geometry) {
        const edgeMap = new Map();
        const index = geometry.index;

        if (!index) {
            console.warn('Geometry must be indexed for dynamic topology');
            return edgeMap;
        }

        const indices = index.array;

        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i];
            const b = indices[i + 1];
            const c = indices[i + 2];
            const faceIndex = i / 3;

            // Create edge keys (sorted to ensure consistency)
            const edges = [
                [Math.min(a, b), Math.max(a, b)],
                [Math.min(b, c), Math.max(b, c)],
                [Math.min(c, a), Math.max(c, a)]
            ];

            for (const [v1, v2] of edges) {
                const key = `${v1}-${v2}`;
                if (!edgeMap.has(key)) {
                    edgeMap.set(key, {
                        v1, v2,
                        faces: [],
                        subdivided: false
                    });
                }
                edgeMap.get(key).faces.push(faceIndex);
            }
        }

        return edgeMap;
    }

    // Check if adaptive subdivision should occur near the brush point
    shouldSubdivide(brushPoint, geometry) {
        if (!this.dynamicTopologyEnabled) return false;

        const positions = geometry.attributes.position;
        const index = geometry.index;
        if (!index) return false;

        const indices = index.array;
        const vertex = new THREE.Vector3();
        const radius = this.chiselSize * 2;

        // Check edges near brush point for length
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i];
            const b = indices[i + 1];
            const c = indices[i + 2];

            // Get face center
            const v1 = new THREE.Vector3().fromBufferAttribute(positions, a);
            const v2 = new THREE.Vector3().fromBufferAttribute(positions, b);
            const v3 = new THREE.Vector3().fromBufferAttribute(positions, c);

            const center = v1.clone().add(v2).add(v3).divideScalar(3);

            // Only check faces near brush
            if (center.distanceTo(brushPoint) < radius) {
                // Check edge lengths
                const len1 = v1.distanceTo(v2);
                const len2 = v2.distanceTo(v3);
                const len3 = v3.distanceTo(v1);

                // If any edge is too long, subdivision is needed
                if (len1 > this.minEdgeLength * 3 ||
                    len2 > this.minEdgeLength * 3 ||
                    len3 > this.minEdgeLength * 3) {
                    return true;
                }
            }
        }

        return false;
    }

    // Perform adaptive subdivision near the brush point
    // This is a simplified version that increases local mesh density
    adaptiveSubdivision(brushPoint, radius) {
        if (!this.dynamicTopologyEnabled) return;

        const geometry = this.rock.geometry;
        const positions = geometry.attributes.position;
        const colors = geometry.attributes.color;
        const index = geometry.index;

        if (!index) {
            console.warn('Cannot subdivide non-indexed geometry');
            return;
        }

        const indices = Array.from(index.array);
        const posArray = Array.from(positions.array);
        const colorArray = colors ? Array.from(colors.array) : null;

        const newIndices = [];
        const edgeMidpoints = new Map(); // Cache midpoints to avoid duplicates

        let vertexCount = positions.count;

        // Process each triangle
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i];
            const b = indices[i + 1];
            const c = indices[i + 2];

            // Get vertices
            const v1 = new THREE.Vector3(
                posArray[a * 3], posArray[a * 3 + 1], posArray[a * 3 + 2]
            );
            const v2 = new THREE.Vector3(
                posArray[b * 3], posArray[b * 3 + 1], posArray[b * 3 + 2]
            );
            const v3 = new THREE.Vector3(
                posArray[c * 3], posArray[c * 3 + 1], posArray[c * 3 + 2]
            );

            const center = v1.clone().add(v2).add(v3).divideScalar(3);

            // Only subdivide faces near brush
            if (center.distanceTo(brushPoint) < radius) {
                // Calculate edge lengths
                const len1 = v1.distanceTo(v2);
                const len2 = v2.distanceTo(v3);
                const len3 = v3.distanceTo(v1);
                const maxLen = Math.max(len1, len2, len3);

                // Only subdivide if edges are long enough
                if (maxLen > this.minEdgeLength * 2) {
                    // Subdivide using midpoint subdivision (1 triangle -> 4 triangles)
                    const getMidpoint = (i1, i2) => {
                        const key = `${Math.min(i1, i2)}-${Math.max(i1, i2)}`;
                        if (edgeMidpoints.has(key)) {
                            return edgeMidpoints.get(key);
                        }

                        // Create new midpoint vertex
                        const p1 = new THREE.Vector3(
                            posArray[i1 * 3], posArray[i1 * 3 + 1], posArray[i1 * 3 + 2]
                        );
                        const p2 = new THREE.Vector3(
                            posArray[i2 * 3], posArray[i2 * 3 + 1], posArray[i2 * 3 + 2]
                        );
                        const mid = p1.clone().add(p2).multiplyScalar(0.5);

                        // Add to position array
                        posArray.push(mid.x, mid.y, mid.z);

                        // Add color (average of endpoints)
                        if (colorArray) {
                            const r = (colorArray[i1 * 3] + colorArray[i2 * 3]) / 2;
                            const g = (colorArray[i1 * 3 + 1] + colorArray[i2 * 3 + 1]) / 2;
                            const b = (colorArray[i1 * 3 + 2] + colorArray[i2 * 3 + 2]) / 2;
                            colorArray.push(r, g, b);
                        }

                        const newIndex = vertexCount++;
                        edgeMidpoints.set(key, newIndex);
                        return newIndex;
                    };

                    // Get midpoint indices for each edge
                    const ab = getMidpoint(a, b);
                    const bc = getMidpoint(b, c);
                    const ca = getMidpoint(c, a);

                    // Create 4 new triangles from the original
                    newIndices.push(a, ab, ca);   // Corner triangle at a
                    newIndices.push(ab, b, bc);   // Corner triangle at b
                    newIndices.push(ca, bc, c);   // Corner triangle at c
                    newIndices.push(ab, bc, ca);  // Center triangle
                } else {
                    // Keep original triangle
                    newIndices.push(a, b, c);
                }
            } else {
                // Keep original triangle (outside brush radius)
                newIndices.push(a, b, c);
            }
        }

        // Check if any subdivision happened
        if (vertexCount === positions.count) {
            return; // No changes needed
        }

        // Create new geometry with subdivided mesh
        const newGeometry = new THREE.BufferGeometry();
        newGeometry.setAttribute('position',
            new THREE.Float32BufferAttribute(posArray, 3));

        if (colorArray) {
            newGeometry.setAttribute('color',
                new THREE.Float32BufferAttribute(colorArray, 3));
        }

        newGeometry.setIndex(newIndices);
        newGeometry.computeVertexNormals();

        // Replace rock geometry
        const oldGeometry = this.rock.geometry;
        this.rock.geometry = newGeometry;
        oldGeometry.dispose();

        // Rebuild neighbor map for smoothing
        this.vertexNeighborMap = this.buildVertexNeighborMap(newGeometry);

        console.log(`Subdivided: ${positions.count} -> ${vertexCount} vertices`);
    }

    // Simplified edge refinement - subdivide longest edges in carved area
    refineEdgesNearPoint(point, radius) {
        // Only refine occasionally to avoid performance issues
        if (Math.random() > 0.3) return;

        this.adaptiveSubdivision(point, radius * 1.5);
    }

    saveGeometryState() {
        if (this.undoHistory.length >= this.maxUndoSteps) {
            this.undoHistory.shift();
        }

        const positions = this.rock.geometry.attributes.position;
        const positionsCopy = new Float32Array(positions.array);
        this.undoHistory.push(positionsCopy);
    }

    undo() {
        if (this.undoHistory.length > 1) {
            this.undoHistory.pop(); // Remove current state
            const previousState = this.undoHistory[this.undoHistory.length - 1];

            const positions = this.rock.geometry.attributes.position;
            positions.array.set(previousState);
            positions.needsUpdate = true;
            this.rock.geometry.computeVertexNormals();
        }
    }

    resetRock() {
        // Completely rebuild the rock
        this.scene.remove(this.rock);
        this.undoHistory = [];
        this.createRock();
    }

    // ==================== ANIMATION ====================

    animate() {
        if (!this.renderer) return;

        requestAnimationFrame(() => this.animate());

        // Update debris particles
        if (this.debrisParticles && this.debrisParticles.length > 0) {
            this.updateDebris();
        }

        this.renderer.render(this.scene, this.camera);
    }

    handleResize() {
        if (!this.renderer) return;

        let container;
        if (this.screens.carving.classList.contains('active')) {
            container = this.carvingContainer;
        } else if (this.screens.guessing.classList.contains('active')) {
            container = this.guessingContainer;
        } else {
            return;
        }

        const width = container.clientWidth;
        const height = container.clientHeight - 60;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    // ==================== GAME FLOW ====================

    showScreen(screenName) {
        Object.values(this.screens).forEach(s => s.classList.remove('active'));
        this.screens[screenName].classList.add('active');
    }

    showModal() { this.modal.classList.add('active'); }
    hideModal() { this.modal.classList.remove('active'); }

    startGame() {
        this.generateNewWord();
        this.wordCard.classList.remove('revealed');
        this.showScreen('word');
    }

    generateNewWord() {
        this.currentWord = getRandomWord();
        this.secretWord.textContent = this.currentWord;
        this.wordCard.classList.remove('revealed');
    }

    revealSecretWord() { this.wordCard.classList.add('revealed'); }

    startCarving() {
        this.showScreen('carving');
        this.currentWordDisplay.textContent = this.currentWord;
        this.undoHistory = [];
        this.currentMode = 'carve';
        this.updateModeIndicator();

        // Initialize Three.js
        setTimeout(() => {
            this.initThreeJS(this.carvingContainer, true);

        }, 100);
    }

    setChiselSize(e) {
        this.chiselSize = parseFloat(e.target.dataset.size);
        this.chiselButtons.forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');
    }

    setTool(e) {
        const btn = e.target.closest('.tool-btn');
        if (!btn || btn.dataset.mode) return;

        this.currentTool = btn.dataset.tool;
        document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }

    setMode(e) {
        const btn = e.target.closest('.tool-btn');
        this.currentMode = btn.dataset.mode;
        this.modeButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateModeIndicator();
    }

    updateModeIndicator() {
        if (this.modeIndicator) {
            if (this.currentMode === 'carve') {
                this.modeIndicator.textContent = '⛏️ Carve Mode';
                this.modeIndicator.style.color = '#f5c563';
            } else {
                this.modeIndicator.textContent = '🔄 Rotate Mode';
                this.modeIndicator.style.color = '#4ade80';
            }
        }
    }

    finishCarving() {
        // Save carved rock positions BEFORE cleanup so guessing screen can display it
        if (this.rock && this.rock.geometry) {
            this.savedCarvedPositions = this.rock.geometry.attributes.position.array.slice();
        }

        this.cleanupThreeJS();
        this.showScreen('transition');
    }

    startGuessing() {
        this.showScreen('guessing');
        this.attempts = 3;
        this.attemptsCount.textContent = this.attempts;
        this.guessInput.value = '';
        this.guessFeedback.textContent = '';
        this.guessFeedback.className = 'guess-feedback';

        // Re-initialize Three.js in guessing container with the carved rock
        setTimeout(() => {
            this.initGuessingView();

            this.guessInput.focus();
        }, 100);
    }

    initGuessingView() {
        // Use the saved carved positions from finishCarving()
        if (!this.savedCarvedPositions) {
            console.error('No saved rock positions found!');
            return;
        }

        const width = this.guessingContainer.clientWidth;
        const height = this.guessingContainer.clientHeight;

        // New scene for guessing
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1512);

        this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        this.camera.position.set(0, 0, 4);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;

        const existingCanvas = this.guessingContainer.querySelector('canvas');
        if (existingCanvas) existingCanvas.remove();

        this.guessingContainer.insertBefore(this.renderer.domElement, this.guessingContainer.firstChild);

        this.setupLighting();
        this.createGroundPlane();

        // Recreate rock with carved geometry - use level 9 to match carving geometry
        const geometry = new THREE.IcosahedronGeometry(1.2, 9);
        geometry.attributes.position.array.set(this.savedCarvedPositions);
        geometry.attributes.position.needsUpdate = true;
        geometry.computeVertexNormals();

        const rockMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b7355,
            roughness: 0.85,
            metalness: 0.05,
            flatShading: false,
        });

        this.rock = new THREE.Mesh(geometry, rockMaterial);
        this.rock.castShadow = true;
        this.rock.receiveShadow = true;
        this.scene.add(this.rock);

        this.setupViewControls(this.guessingContainer);
        this.animate();
    }

    cleanupThreeJS() {
        if (this.renderer) {
            this.renderer.dispose();
        }
    }

    submitGuess() {
        const guess = this.guessInput.value.trim().toUpperCase();
        if (!guess) { this.showFeedback('Please enter a guess!', false); return; }

        if (guess === this.currentWord.toUpperCase()) {
            this.showResult(true);
        } else {
            this.attempts--;
            this.attemptsCount.textContent = this.attempts;
            if (this.attempts <= 0) {
                this.showResult(false);
            } else {
                this.showFeedback(`Not quite! ${this.attempts} attempts left.`, false);
                this.guessInput.value = '';
                this.guessInput.focus();
            }
        }
    }

    showFeedback(message, isCorrect) {
        this.guessFeedback.textContent = message;
        this.guessFeedback.className = 'guess-feedback ' + (isCorrect ? 'correct' : 'wrong');
    }

    showResult(won) {
        // Save rock state before cleanup
        const carvedPositions = this.rock.geometry.attributes.position.array.slice();

        this.cleanupThreeJS();
        this.showScreen('result');

        if (won) {
            this.resultIcon.textContent = '🎉';
            this.resultTitle.textContent = 'Amazing!';
            this.resultTitle.className = 'result-title win';
            this.resultMessage.textContent = 'The guesser figured it out!';
        } else {
            this.resultIcon.textContent = '😅';
            this.resultTitle.textContent = 'Nice Try!';
            this.resultTitle.className = 'result-title lose';
            this.resultMessage.textContent = 'Better luck next time!';
        }
        this.revealWord.textContent = this.currentWord;

        // Show result in 3D
        setTimeout(() => {
            this.initResultView(carvedPositions);
        }, 100);
    }

    initResultView(carvedPositions) {
        const container = this.resultContainer;
        const width = Math.min(300, container.clientWidth);
        const height = 250;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1512);

        this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        this.camera.position.set(0, 0, 4);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        container.innerHTML = '';
        container.appendChild(this.renderer.domElement);

        this.setupLighting();

        // Create result rock
        const geometry = new THREE.IcosahedronGeometry(1.2, 5);
        geometry.attributes.position.array.set(carvedPositions);
        geometry.attributes.position.needsUpdate = true;
        geometry.computeVertexNormals();

        const rockMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b7355,
            roughness: 0.85,
            metalness: 0.05,
            flatShading: false,
        });

        this.rock = new THREE.Mesh(geometry, rockMaterial);
        this.rock.castShadow = true;
        this.scene.add(this.rock);

        // Auto-rotate
        const autoRotate = () => {
            if (!this.screens.result.classList.contains('active')) return;
            this.rock.rotation.y += 0.01;
            requestAnimationFrame(autoRotate);
        };

        this.animate();
        autoRotate();
    }



    resetGame() {
        this.cleanupThreeJS();
        this.showScreen('menu');
        this.wordCard.classList.remove('revealed');
        this.isCarving = false;
    }
}

document.addEventListener('DOMContentLoaded', () => { window.game = new RockCarvingGame(); });
