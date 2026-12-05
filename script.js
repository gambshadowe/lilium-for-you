
/* ============================================================
   LILIUM FOR YOU — TRUE 3D BOUQUET ENGINE 7.3
   THREE.JS 0.187.0

   Five lilies with different 3D orientations.
   One connected bouquet with a richer rose-pink particle wrapper.
   All flowers, petals, leaves, stems and ribbons are procedural.
============================================================ */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";


/* ============================================================
   01. CONFIGURATION
============================================================ */

const CONFIG = {
    camera: {
        desktop: new THREE.Vector3(-2.2, 4.7, 17.2),
        mobile: new THREE.Vector3(-1.38, 4.9, 19.0),
        target: new THREE.Vector3(-2.2, 3.05, 0),
        desktopFov: 42,
        mobileFov: 50
    },

    particles: {
        petalRows: 53,
        petalColumns: 44,
        mobilePetalRows: 37,
        mobilePetalColumns: 33,
        pixelRatio: 1.5,
        mobilePixelRatio: 1.1
    },

    bouquet: {
        tieY: 0.92,
        wrapperBottom: 0.90,
        wrapperTop: 3.42
    }
};


/* ============================================================
   02. DOM AND STATE
============================================================ */

const DOM = {
    experience: document.getElementById("experience"),
    canvas: document.getElementById("scene"),
    loading: document.getElementById("loading-screen"),
    progress: document.getElementById("loading-progress"),
    error: document.getElementById("error-message"),
    reset: document.getElementById("reset-view"),
    zoomIn: document.getElementById("zoom-in"),
    zoomOut: document.getElementById("zoom-out"),
    performance: document.getElementById("performance")
};

const STATE = {
    mobile: window.innerWidth < 700 ||
        window.matchMedia("(pointer: coarse)").matches,

    running: false,
    elapsed: 0,
    previousTime: 0,
    frames: 0,
    fpsElapsed: 0
};

let scene = null;
let camera = null;
let renderer = null;
let controls = null;

let particleGeometry = null;
let particleMaterial = null;
let particlePoints = null;

let initialCameraPosition = null;
let initialCameraTarget = null;
let activeFlower = null;

const PARTICLES = {
    position: [],
    start: [],
    pose: [],
    type: [],
    part: [],
    gaitWeight: [],
    red: [],
    pink: [],
    colorMix: [],
    size: [],
    alpha: [],
    delay: [],
    phase: [],
    glow: [],
    pulse: [],
    sparkle: []
};

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);


/* ============================================================
   03. MATH HELPERS
============================================================ */

const M = {
    random(min, max) {
        return min + Math.random() * (max - min);
    },

    clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    },

    smooth(a, b, x) {
        const t = M.clamp((x - a) / (b - a), 0, 1);
        return t * t * (3 - 2 * t);
    },

    color(value) {
        return new THREE.Color(value);
    },

    randomDirection() {
        const z = M.random(-1, 1);
        const a = M.random(0, Math.PI * 2);
        const r = Math.sqrt(1 - z * z);

        return new THREE.Vector3(
            r * Math.cos(a),
            r * Math.sin(a),
            z
        );
    }
};


/* ============================================================
   04. FLOWER ORIENTATION
============================================================ */

function createFlowerQuaternion(direction, roll = 0) {
    const normal = direction.clone().normalize();

    const alignment = new THREE.Quaternion()
        .setFromUnitVectors(AXIS_Z, normal);

    const twist = new THREE.Quaternion()
        .setFromAxisAngle(AXIS_Z, roll);

    return alignment.multiply(twist);
}


function transformFlowerPoint(spec, localPoint) {
    const point = localPoint.clone()
        .multiplyScalar(spec.scale);

    point.applyQuaternion(spec.quaternion);
    point.add(spec.center);

    return point;
}


/* ============================================================
   05. CURRENT FLOWER TRANSFORM
============================================================ */

function flowerToWorld(localPoint) {
    return transformFlowerPoint(activeFlower, localPoint);
}


/* ============================================================
   06. PARTICLE REGISTRATION
   Every particle keeps its own permanent color blend.
============================================================ */

function addParticle(worldPosition, redColor, pinkColor, options = {}) {
    const particleType = options.type ?? 0;
    const targetPosition = worldPosition.clone();

    // Shrink the bouquet and place its handle beside the cat's front paws.
    // Mobile coordinates follow the cat's own horizontal mobile offset.
    if (particleType === 0) {
        const pivot = new THREE.Vector3(0, 1.2, 0);
        targetPosition
            .sub(pivot)
            .multiplyScalar(0.62)
            .add(pivot);

        targetPosition.add(new THREE.Vector3(
            STATE.mobile ? -1.28 : -2.10,
            0.26,
            0.42
        ));
    }

    // Bouquet particles begin around the cat's paws, then grow outward
    // into the smaller bouquet. Other particles keep their wide-field start.
    const start = particleType === 0
        ? new THREE.Vector3(
            (STATE.mobile ? -1.45 : -2.27) + M.random(-0.22, 0.22),
            1.48 + M.random(-0.18, 0.18),
            0.52 + M.random(-0.24, 0.24)
        )
        : new THREE.Vector3(
            M.random(-7.3, 7.3),
            M.random(0.25, 8.5),
            M.random(-4.8, 4.8)
        );

    const c1 = redColor.isColor
        ? redColor.clone()
        : M.color(redColor);

    const c2 = pinkColor.isColor
        ? pinkColor.clone()
        : M.color(pinkColor);

    PARTICLES.position.push(
        targetPosition.x,
        targetPosition.y,
        targetPosition.z
    );

    PARTICLES.start.push(
        start.x,
        start.y,
        start.z
    );

    const pose = options.pose ?? targetPosition;

    PARTICLES.pose.push(
        pose.x,
        pose.y,
        pose.z
    );

    // 0 = bouquet, 1 = cat, 2 = ambient firefly.
    PARTICLES.type.push(particleType);
    PARTICLES.part.push(options.part ?? 0);
    PARTICLES.gaitWeight.push(options.gaitWeight ?? 0);

    PARTICLES.red.push(c1.r, c1.g, c1.b);
    PARTICLES.pink.push(c2.r, c2.g, c2.b);

    const mixMin = options.mixMin ?? 0.08;
    const mixMax = options.mixMax ?? 0.92;

    PARTICLES.colorMix.push(
        options.colorMix ?? M.random(mixMin, mixMax)
    );

    PARTICLES.size.push(options.size ?? M.random(0.62, 0.95));
    PARTICLES.alpha.push(options.alpha ?? M.random(0.68, 0.96));
    PARTICLES.delay.push(options.delay ?? M.random(0, 0.2));
    PARTICLES.phase.push(M.random(0, Math.PI * 2));
    PARTICLES.glow.push(options.glow ?? M.random(0.55, 1));
    PARTICLES.pulse.push(options.pulse ?? M.random(3.0, 8.0));
    PARTICLES.sparkle.push(options.sparkle ?? M.random(0.5, 1));
}


/* ============================================================
   07. PETAL SURFACE
============================================================ */

function petalPoint(t, u, length, width, angle, phase, outer) {
    const silhouette = Math.pow(
        Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.86))),
        0.59
    );

    const edgeWave =
        Math.sin(t * 14 + phase) *
        0.019 *
        Math.pow(Math.abs(u), 2);

    const halfWidth =
        width *
        silhouette *
        (0.82 + 0.18 * t) *
        (1 + edgeWave);

    const radial = length * t;

    const lateral =
        u * halfWidth +
        Math.sin(t * 5 + phase) * 0.016 * t;

    const x =
        Math.cos(angle) * radial -
        Math.sin(angle) * lateral;

    const y =
        Math.sin(angle) * radial +
        Math.cos(angle) * lateral;

    const cup =
        0.11 *
        (1 - u * u) *
        Math.sin(Math.PI * t);

    const edgeCurl =
        -0.045 *
        Math.pow(Math.abs(u), 2) *
        Math.sin(Math.PI * t);

    const tipCurl = 0.12 * Math.pow(t, 4);

    const smallFold =
        0.012 *
        Math.sin(t * 17 + phase) *
        Math.abs(u);

    const z =
        cup +
        edgeCurl +
        tipCurl +
        smallFold +
        (outer ? -0.018 : 0.018);

    return flowerToWorld(new THREE.Vector3(x, y, z));
}


/* ============================================================
   08. RICH PETAL COLORS
============================================================ */

function petalColors(t, u, outer) {
    const redRoot = M.color(outer ? "#4c0718" : "#64091f");
    const redMiddle = M.color(outer ? "#941631" : "#b31e43");
    const redTip = M.color(outer ? "#c33e60" : "#d94e76");

    const pinkRoot = M.color(outer ? "#81223f" : "#9b2d50");
    const pinkMiddle = M.color(outer ? "#c83e70" : "#df5687");
    const pinkTip = M.color(outer ? "#e77b9d" : "#f28eae");

    const red = redRoot.clone().lerp(
        redMiddle,
        M.smooth(0.06, 0.62, t)
    );

    red.lerp(
        redTip,
        M.smooth(0.56, 1, t) * 0.68
    );

    red.lerp(
        M.color("#70142c"),
        Math.pow(Math.abs(u), 3) * 0.17
    );

    const pink = pinkRoot.clone().lerp(
        pinkMiddle,
        M.smooth(0.04, 0.68, t)
    );

    pink.lerp(
        pinkTip,
        M.smooth(0.58, 1, t) * 0.65
    );

    pink.lerp(
        M.color("#aa4b69"),
        Math.pow(Math.abs(u), 3) * 0.12
    );

    red.offsetHSL(
        M.random(-0.012, 0.012),
        M.random(-0.025, 0.035),
        M.random(-0.025, 0.025)
    );

    pink.offsetHSL(
        M.random(-0.015, 0.015),
        M.random(-0.025, 0.035),
        M.random(-0.020, 0.025)
    );

    red.multiplyScalar(M.random(0.97, 1.025));
    pink.multiplyScalar(M.random(0.98, 1.02));

    return { red, pink };
}


/* ============================================================
   09. PETAL VEINS
============================================================ */

function createPetalVeins(
    length,
    width,
    angle,
    phase,
    outer,
    flowerDelay
) {
    const tracks = [-0.68, -0.36, 0, 0.36, 0.68];

    for (const track of tracks) {
        for (let i = 0; i < 34; i++) {
            const t = 0.12 + (i / 33) * 0.76;

            const p = petalPoint(
                t,
                track,
                length,
                width,
                angle,
                phase,
                outer
            );

            p.z += 0.009;

            addParticle(
                p,
                track === 0 ? "#98364b" : "#83253b",
                track === 0 ? "#df91a5" : "#cf758e",
                {
                    size: M.random(0.48, 0.7),
                    alpha: M.random(0.24, 0.46),
                    glow: 0.25,
                    sparkle: 0.18,
                    mixMin: 0.18,
                    mixMax: 0.76,
                    delay: 0.12 + flowerDelay + M.random(0, 0.14)
                }
            );
        }
    }
}


/* ============================================================
   10. PETAL SPOTS
============================================================ */

function createPetalSpots(
    length,
    width,
    angle,
    phase,
    outer,
    flowerDelay
) {
    const count = STATE.mobile ? 34 : 58;

    const spotColors = [
        ["#570d20", "#a94a68"],
        ["#68152b", "#c05c78"],
        ["#75172e", "#d07891"],
        ["#4c0b21", "#a64c72"]
    ];

    for (let i = 0; i < count; i++) {
        const t = M.random(0.13, 0.45);
        const u = M.random(-0.74, 0.74);

        const p = petalPoint(
            t,
            u,
            length,
            width,
            angle,
            phase,
            outer
        );

        p.z += 0.012;

        const selected = spotColors[
            Math.floor(Math.random() * spotColors.length)
        ];

        addParticle(p, selected[0], selected[1], {
            size: M.random(0.42, 0.68),
            alpha: M.random(0.28, 0.52),
            glow: 0.2,
            sparkle: 0.12,
            mixMin: 0.12,
            mixMax: 0.66,
            delay: 0.12 + flowerDelay + M.random(0, 0.14)
        });
    }
}


/* ============================================================
   11. BUILD ONE PETAL
============================================================ */

function createPetal(index, flowerDelay) {
    const outer = index % 2 === 0;

    const angle =
        index * Math.PI / 3 +
        Math.sin(index * 2.1) * 0.018;

    const phase = index * 1.13 + activeFlower.seed;

    const length = outer
        ? M.random(1.48, 1.62)
        : M.random(1.57, 1.72);

    const width = outer
        ? M.random(0.46, 0.51)
        : M.random(0.50, 0.56);

    const rows = STATE.mobile
        ? CONFIG.particles.mobilePetalRows
        : CONFIG.particles.petalRows;

    const cols = STATE.mobile
        ? CONFIG.particles.mobilePetalColumns
        : CONFIG.particles.petalColumns;

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const t =
                0.025 +
                ((row + Math.random() * 0.85) / rows) * 0.95;

            const u =
                ((col + Math.random() * 0.85) / cols) * 2 - 1;

            const p = petalPoint(
                t,
                u,
                length,
                width,
                angle,
                phase,
                outer
            );

            const c = petalColors(t, u, outer);

            addParticle(p, c.red, c.pink, {
                size: M.random(0.64, 0.94),
                alpha: M.random(0.76, 0.98),
                glow: M.random(0.68, 1),
                sparkle: M.random(0.6, 1),
                mixMin: 0.04,
                mixMax: 0.96,
                delay: 0.1 + flowerDelay + M.random(0, 0.19)
            });
        }
    }

    createPetalVeins(
        length,
        width,
        angle,
        phase,
        outer,
        flowerDelay
    );

    createPetalSpots(
        length,
        width,
        angle,
        phase,
        outer,
        flowerDelay
    );
}


function createFlowerPetals(flowerDelay) {
    for (let i = 0; i < 6; i++) {
        createPetal(i, flowerDelay);
    }
}


/* ============================================================
   12. STEM CURVES
============================================================ */

function createStemCurve(spec) {
    const head = spec.head.clone();

    const base = new THREE.Vector3(
        spec.baseX,
        0.08,
        spec.baseZ
    );

    const midX = spec.center.x * 0.42;
    const midZ = spec.center.z * 0.30;

    return new THREE.CatmullRomCurve3([
        base,

        new THREE.Vector3(
            spec.baseX * 0.65,
            0.92,
            spec.baseZ * 0.65
        ),

        new THREE.Vector3(
            midX * 0.5,
            2.05,
            midZ
        ),

        new THREE.Vector3(
            midX,
            3.22,
            midZ * 1.5
        ),

        new THREE.Vector3(
            head.x * 0.84,
            head.y - 0.65,
            head.z * 0.85
        ),

        head
    ], false, "catmullrom", 0.42);
}


function createStem(curve, flowerDelay) {
    const count = STATE.mobile ? 1250 : 1850;

    for (let i = 0; i < count; i++) {
        const t = (i + Math.random()) / count;

        const center = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();

        const helper = Math.abs(tangent.y) > 0.9
            ? AXIS_X
            : AXIS_Z;

        const normal = new THREE.Vector3()
            .crossVectors(tangent, helper)
            .normalize();

        const binormal = new THREE.Vector3()
            .crossVectors(tangent, normal)
            .normalize();

        const angle = M.random(0, Math.PI * 2);

        const radius =
            M.random(0.014, 0.043) *
            (1 - 0.18 * t);

        const p = center.clone()
            .addScaledVector(normal, Math.cos(angle) * radius)
            .addScaledVector(binormal, Math.sin(angle) * radius);

        const c1 = M.color("#18321f").lerp(
            M.color("#47723c"),
            M.random(0.1, 0.65)
        );

        const c2 = M.color("#405f32").lerp(
            M.color("#91ad61"),
            M.random(0.1, 0.48)
        );

        addParticle(p, c1, c2, {
            size: M.random(0.58, 0.86),
            alpha: M.random(0.66, 0.9),
            glow: M.random(0.23, 0.43),
            sparkle: M.random(0.14, 0.35),
            mixMin: 0.15,
            mixMax: 0.8,
            delay: flowerDelay * 0.22 + M.random(0, 0.16)
        });
    }
}


/* ============================================================
   13. LEAVES
============================================================ */

function leafSurface(
    base,
    direction,
    lateral,
    t,
    u,
    length,
    width
) {
    const silhouette = Math.pow(
        Math.max(0, Math.sin(Math.PI * t)),
        0.72
    );

    const halfWidth =
        width *
        silhouette *
        (0.78 + 0.22 * t);

    const p = base.clone()
        .addScaledVector(direction, length * t)
        .addScaledVector(lateral, u * halfWidth);

    p.y +=
        0.105 * Math.sin(Math.PI * t) -
        0.085 * t * t +
        0.045 * (1 - u * u) * Math.sin(Math.PI * t);

    return p;
}


function createLeaf(curve, spec, flowerDelay) {
    const base = curve.getPointAt(spec.at);

    const direction = new THREE.Vector3(
        spec.dx,
        spec.rise,
        spec.dz
    ).normalize();

    const lateral = new THREE.Vector3(
        -spec.dz,
        0.35,
        spec.dx
    ).normalize();

    const rows = STATE.mobile ? 17 : 23;
    const cols = STATE.mobile ? 15 : 19;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const t = (r + Math.random() * 0.8) / rows;
            const u = (c / (cols - 1)) * 2 - 1;

            const p = leafSurface(
                base,
                direction,
                lateral,
                t,
                u,
                spec.length,
                spec.width
            );

            const green = M.color("#193321").lerp(
                M.color("#527b3e"),
                Math.sin(Math.PI * t) * 0.72
            );

            const light = M.color("#3b5932").lerp(
                M.color("#a0b978"),
                Math.pow(1 - Math.abs(u), 2) * 0.32
            );

            addParticle(p, green, light, {
                size: M.random(0.52, 0.84),
                alpha: M.random(0.64, 0.91),
                glow: M.random(0.22, 0.43),
                sparkle: M.random(0.12, 0.31),
                mixMin: 0.14,
                mixMax: 0.84,
                delay: 0.08 + flowerDelay * 0.25 + M.random(0, 0.16)
            });
        }
    }

    // Central leaf vein.
    for (let i = 0; i < 68; i++) {
        const t = 0.04 + (i / 67) * 0.92;

        const p = leafSurface(
            base,
            direction,
            lateral,
            t,
            0,
            spec.length,
            spec.width
        );

        p.y += 0.012;

        addParticle(p, "#526e40", "#b3c985", {
            size: M.random(0.48, 0.68),
            alpha: 0.62,
            glow: 0.27,
            sparkle: 0.15,
            mixMin: 0.2,
            mixMax: 0.85,
            delay: 0.08 + flowerDelay * 0.25
        });
    }
}


function createLeaves(curve, flowerDelay, index) {
    const side = index % 2 === 0 ? -1 : 1;

    const specs = [
        {
            at: 0.25,
            length: 1.05,
            width: 0.22,
            dx: side * 0.92,
            dz: 0.25,
            rise: 0.12
        },

        {
            at: 0.46,
            length: 0.94,
            width: 0.20,
            dx: -side * 0.78,
            dz: -0.30,
            rise: 0.14
        }
    ];

    if (index === 0 || index === 2 || index === 4) {
        specs.push({
            at: 0.62,
            length: 0.78,
            width: 0.17,
            dx: side * 0.72,
            dz: 0.48,
            rise: 0.18
        });
    }

    specs.forEach(spec => {
        createLeaf(curve, spec, flowerDelay);
    });
}


/* ============================================================
   14. FLOWER CENTER, STAMENS AND POLLEN
============================================================ */

function createFilament(
    start,
    end,
    count,
    colorA,
    colorB,
    delay
) {
    const control = start.clone().lerp(end, 0.5);

    control.z += 0.045;
    control.y += 0.025;

    const curve = new THREE.QuadraticBezierCurve3(
        start,
        control,
        end
    );

    for (let i = 0; i < count; i++) {
        const p = curve.getPoint(
            (i + Math.random()) / count
        );

        const d = M.random(0.002, 0.008);

        p.x += M.random(-d, d);
        p.y += M.random(-d, d);
        p.z += M.random(-d, d);

        addParticle(p, colorA, colorB, {
            size: M.random(0.55, 0.82),
            alpha: M.random(0.74, 0.96),
            glow: M.random(0.38, 0.64),
            sparkle: M.random(0.48, 0.8),
            delay: delay + M.random(0, 0.16)
        });
    }
}


function createAnther(center, start, end, delay) {
    const axis = end.clone().sub(start).normalize();

    const helper = Math.abs(axis.y) < 0.8
        ? AXIS_Y
        : AXIS_X;

    const a = new THREE.Vector3()
        .crossVectors(axis, helper)
        .normalize();

    const b = new THREE.Vector3()
        .crossVectors(axis, a)
        .normalize();

    const goldPalette = [
        ["#84501f", "#d6a548"],
        ["#98632a", "#e7bd60"],
        ["#76502c", "#e0b66a"],
        ["#a06b2d", "#f0cf79"]
    ];

    for (let i = 0; i < 125; i++) {
        const along = M.random(-0.07, 0.07);
        const angle = M.random(0, Math.PI * 2);
        const radius = Math.sqrt(Math.random());

        const p = center.clone()
            .addScaledVector(axis, along)
            .addScaledVector(a, Math.cos(angle) * radius * 0.020)
            .addScaledVector(b, Math.sin(angle) * radius * 0.020);

        const selected = goldPalette[
            Math.floor(Math.random() * goldPalette.length)
        ];

        addParticle(p, selected[0], selected[1], {
            size: M.random(0.6, 0.9),
            alpha: M.random(0.76, 0.98),
            glow: 0.58,
            sparkle: M.random(0.48, 0.8),
            mixMin: 0.38,
            mixMax: 0.94,
            delay
        });
    }

    // Golden pollen particles.
    for (let i = 0; i < 18; i++) {
        const p = center.clone().add(
            M.randomDirection().multiplyScalar(
                M.random(0.02, 0.065)
            )
        );

        addParticle(p, "#b47b31", "#ffe29a", {
            size: M.random(0.42, 0.65),
            alpha: M.random(0.58, 0.85),
            glow: 0.82,
            sparkle: 0.95,
            mixMin: 0.52,
            mixMax: 1,
            delay: delay + 0.08
        });
    }
}


function createFlowerCenter(flowerDelay) {
    const center = flowerToWorld(
        new THREE.Vector3(0, 0, 0.16)
    );

    for (let i = 0; i < 300; i++) {
        const p = center.clone().add(
            M.randomDirection().multiplyScalar(
                Math.cbrt(Math.random()) *
                0.095 *
                activeFlower.scale
            )
        );

        addParticle(p, "#64172b", "#bd6680", {
            size: M.random(0.58, 0.9),
            alpha: M.random(0.76, 0.98),
            glow: 0.52,
            sparkle: 0.52,
            mixMin: 0.12,
            mixMax: 0.83,
            delay: 0.1 + flowerDelay
        });
    }

    for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3 + 0.2;

        const start = flowerToWorld(
            new THREE.Vector3(0, 0, 0.18)
        );

        const end = flowerToWorld(
            new THREE.Vector3(
                Math.cos(angle) * 0.30,
                Math.sin(angle) * 0.27,
                0.52
            )
        );

        createFilament(
            start,
            end,
            76,
            "#a98960",
            "#dfc18d",
            0.14 + flowerDelay
        );

        createAnther(
            end,
            start,
            end,
            0.2 + flowerDelay
        );
    }

    const pistilTip = flowerToWorld(
        new THREE.Vector3(0.01, 0.07, 0.66)
    );

    const pistilBase = flowerToWorld(
        new THREE.Vector3(0, 0, 0.18)
    );

    createFilament(
        pistilBase,
        pistilTip,
        145,
        "#a78b63",
        "#e0c999",
        0.16 + flowerDelay
    );

    for (let lobe = 0; lobe < 3; lobe++) {
        const angle = lobe * Math.PI * 2 / 3;

        const point = pistilTip.clone().add(
            new THREE.Vector3(
                Math.cos(angle) * 0.03,
                Math.sin(angle) * 0.03,
                0
            )
        );

        for (let i = 0; i < 48; i++) {
            const p = point.clone().add(
                M.randomDirection().multiplyScalar(
                    Math.cbrt(Math.random()) * 0.035
                )
            );

            addParticle(p, "#875238", "#d0a07b", {
                size: M.random(0.55, 0.82),
                alpha: M.random(0.72, 0.93),
                glow: 0.48,
                sparkle: 0.48,
                mixMin: 0.2,
                mixMax: 0.88,
                delay: 0.2 + flowerDelay
            });
        }
    }
}


/* ============================================================
   15. RICHER ROSE-PINK WRAPPING PAPER
============================================================ */

function wrappingPaperPoint(t, angle) {
    const baseRadius = 0.43 + 1.82 * t;

    const pleat =
        1 +
        0.055 * Math.sin(angle * 8 + t * 1.8) +
        0.025 * Math.sin(angle * 15 - t * 2.2);

    const radiusX = baseRadius * pleat;
    const radiusZ = baseRadius * 0.62 * pleat;

    const x = Math.cos(angle) * radiusX;
    const z = Math.sin(angle) * radiusZ;

    const peaks = Math.pow(
        Math.max(0, Math.cos(angle * 5 + 0.4)),
        4
    );

    const edgeLift = 0.16 * Math.pow(t, 5) * peaks;

    const y =
        CONFIG.bouquet.wrapperBottom +
        (CONFIG.bouquet.wrapperTop - CONFIG.bouquet.wrapperBottom) * t +
        edgeLift;

    return new THREE.Vector3(x, y, z);
}


function createWrappingPaper() {
    const rows = STATE.mobile ? 52 : 76;
    const columns = STATE.mobile ? 110 : 150;

    // Main paper surface: stronger rose-pink color.
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < columns; col++) {
            const t =
                0.015 +
                ((row + Math.random() * 0.9) / rows) * 0.97;

            const angle =
                ((col + Math.random() * 0.8) / columns) *
                Math.PI * 2;

            const p = wrappingPaperPoint(t, angle);

            const foldLight =
                0.5 + 0.5 * Math.sin(angle * 7 + t * 5);

            const redColor = M.color("#bd416b").lerp(
                M.color("#e96e96"),
                foldLight * 0.48
            );

            const pinkColor = M.color("#f18eae").lerp(
                M.color("#ffd1e1"),
                foldLight * 0.58
            );

            addParticle(p, redColor, pinkColor, {
                size: M.random(0.55, 0.82),
                alpha: M.random(0.80, 0.98),
                glow: M.random(0.32, 0.50),
                sparkle: M.random(0.12, 0.28),
                mixMin: 0.16,
                mixMax: 0.95,
                delay: 0.12 + M.random(0, 0.12)
            });
        }
    }

    // Raised folds.
    for (let fold = 0; fold < 10; fold++) {
        const baseAngle = fold / 10 * Math.PI * 2;

        for (let i = 0; i < 125; i++) {
            const t = 0.02 + (i / 124) * 0.98;

            const angle =
                baseAngle +
                Math.sin(t * 3.4 + fold) * 0.028;

            const p = wrappingPaperPoint(t, angle);

            p.x += Math.cos(angle) * 0.012;
            p.z += Math.sin(angle) * 0.012;

            addParticle(p, "#d65d83", "#ffc4d8", {
                size: M.random(0.48, 0.72),
                alpha: M.random(0.55, 0.78),
                glow: 0.34,
                sparkle: 0.18,
                mixMin: 0.25,
                mixMax: 0.95,
                delay: 0.15
            });
        }
    }

    // Bright upper edge.
    for (let i = 0; i < 720; i++) {
        const angle = (i / 720) * Math.PI * 2;

        const p = wrappingPaperPoint(1, angle);

        addParticle(p, "#e7789d", "#ffd1e1", {
            size: M.random(0.50, 0.78),
            alpha: M.random(0.74, 0.94),
            glow: 0.46,
            sparkle: 0.30,
            mixMin: 0.3,
            mixMax: 0.98,
            delay: 0.18
        });
    }

    // Front folded panels.
    for (let panel = 0; panel < 5; panel++) {
        const centerAngle =
            Math.PI * 0.5 +
            (panel - 2) * 0.40;

        for (let row = 0; row < 38; row++) {
            const t = 0.28 + (row / 37) * 0.68;

            for (let col = 0; col < 13; col++) {
                const u = (col / 12) * 2 - 1;

                const angle =
                    centerAngle +
                    u * 0.16 * Math.sin(Math.PI * t);

                const p = wrappingPaperPoint(t, angle);

                p.z += 0.018;

                const shade = Math.abs(u);

                addParticle(
                    p,
                    M.color("#c44c76").lerp(
                        M.color("#e982a2"),
                        1 - shade
                    ),
                    M.color("#f39fba").lerp(
                        M.color("#ffd1e1"),
                        1 - shade
                    ),
                    {
                        size: M.random(0.44, 0.68),
                        alpha: M.random(0.50, 0.76),
                        glow: 0.29,
                        sparkle: 0.15,
                        mixMin: 0.25,
                        mixMax: 0.95,
                        delay: 0.16
                    }
                );
            }
        }
    }
}


/* ============================================================
   16. BOUQUET TIE AND RIBBON
============================================================ */

function createTie() {
    const y = CONFIG.bouquet.tieY;

    // Main band.
    for (let i = 0; i < 720; i++) {
        const angle = (i / 720) * Math.PI * 2;

        const p = new THREE.Vector3(
            Math.cos(angle) * 0.44,
            y + 0.045 * Math.sin(angle * 3),
            Math.sin(angle) * 0.30
        );

        addParticle(p, "#843b55", "#e7aabc", {
            size: M.random(0.58, 0.9),
            alpha: M.random(0.78, 0.98),
            glow: 0.46,
            sparkle: 0.42,
            mixMin: 0.15,
            mixMax: 0.88,
            delay: 0.12
        });
    }

    // Second ribbon edge.
    for (let i = 0; i < 540; i++) {
        const angle = (i / 540) * Math.PI * 2;

        const p = new THREE.Vector3(
            Math.cos(angle) * 0.44,
            y + 0.105,
            Math.sin(angle) * 0.30
        );

        addParticle(p, "#a45c70", "#f0c0cb", {
            size: M.random(0.48, 0.70),
            alpha: M.random(0.50, 0.75),
            glow: 0.32,
            sparkle: 0.24,
            mixMin: 0.2,
            mixMax: 0.88,
            delay: 0.14
        });
    }

    // Central knot.
    for (let i = 0; i < 250; i++) {
        const p = new THREE.Vector3(
            M.random(-0.12, 0.12),
            y + M.random(-0.09, 0.09),
            0.34 + M.random(-0.055, 0.055)
        );

        addParticle(p, "#93465e", "#edb6c5", {
            size: M.random(0.58, 0.92),
            alpha: 0.92,
            glow: 0.48,
            sparkle: 0.5,
            mixMin: 0.2,
            mixMax: 0.9,
            delay: 0.14
        });
    }

    // Ribbon loops.
    for (const side of [-1, 1]) {
        for (let i = 0; i < 330; i++) {
            const t = i / 329;
            const angle = t * Math.PI * 2;

            const centerX =
                side * (0.15 + 0.27 * Math.sin(angle));

            const centerY =
                y + 0.10 + 0.12 * Math.cos(angle);

            const centerZ =
                0.35 + 0.055 * Math.sin(angle);

            for (let band = -1; band <= 1; band++) {
                const p = new THREE.Vector3(
                    centerX + band * 0.018 * side,
                    centerY + band * 0.012,
                    centerZ
                );

                addParticle(p, "#8c435b", "#e9aabc", {
                    size: M.random(0.48, 0.75),
                    alpha: M.random(0.68, 0.91),
                    glow: 0.35,
                    sparkle: 0.3,
                    mixMin: 0.14,
                    mixMax: 0.9,
                    delay: 0.16
                });
            }
        }
    }

    // Ribbon tails.
    for (const side of [-1, 1]) {
        for (let i = 0; i < 190; i++) {
            const t = i / 189;

            const centerX =
                side * (0.13 + t * 0.53) +
                side * Math.sin(t * Math.PI) * 0.07;

            const centerY = y - t * 0.86;

            const centerZ =
                0.34 + 0.035 * Math.sin(t * Math.PI);

            const width =
                0.018 + 0.065 * Math.sin(Math.PI * t);

            for (let j = 0; j < 9; j++) {
                const u = (j / 8) * 2 - 1;

                const p = new THREE.Vector3(
                    centerX + u * width,
                    centerY - Math.abs(u) * 0.035,
                    centerZ + 0.025 * Math.cos(u * Math.PI / 2)
                );

                addParticle(p, "#965367", "#e9b1bf", {
                    size: M.random(0.46, 0.70),
                    alpha: M.random(0.70, 0.90),
                    glow: 0.34,
                    sparkle: 0.27,
                    mixMin: 0.15,
                    mixMax: 0.9,
                    delay: 0.17
                });
            }
        }
    }
}


/* ============================================================
   17. PARTICLE CAT — ARRIVE, THEN KNEEL
============================================================ */

const CAT = {
    centerX: -3.35,
    faceY: 2.66,
    frontZ: 0.48
};

const CAT_SCALE = 1.20;
const CAT_PIVOT = new THREE.Vector3(-3.35, 1.65, 0);

const CAT_PART = {
    BODY: 0,
    LEFT_ARM: 1,
    RIGHT_ARM: 2,
    LEFT_LEG: 3,
    RIGHT_LEG: 4,
    TAIL: 5,
    HEAD: 6,
    EYES: 7
};

function catPoseBeforeKneeling(point, part = CAT_PART.BODY, weight = 0) {
    const travel = 4.80;
    const walk = point.clone();

    // Start just outside the left side of the presentation area.
    walk.x -= travel;

    // During the approach the forepaws rest nearer the chest rather than
    // remaining stretched toward the bouquet. The shader swings them naturally.
    if (part === CAT_PART.LEFT_ARM || part === CAT_PART.RIGHT_ARM) {
        walk.x -= 0.20 * weight;
        walk.y += 0.13 * weight;
    }

    // A small alternating stance makes the two feet visibly separate.
    if (part === CAT_PART.LEFT_LEG) walk.z += 0.055 * weight;
    if (part === CAT_PART.RIGHT_LEG) walk.z -= 0.055 * weight;

    return walk;
}

function addCatParticle(point, colorA = "#62586f", colorB = "#c5b4ca", options = {}) {
    // Enlarge the cat around its torso; the model remains a volumetric particle cloud.
    const finalPoint = point.clone()
        .sub(CAT_PIVOT)
        .multiplyScalar(CAT_SCALE)
        .add(CAT_PIVOT);

    if (STATE.mobile) finalPoint.x += 0.82;

    const part = options.part ?? (point.y > 2.25 ? CAT_PART.HEAD : CAT_PART.BODY);
    const gaitWeight = options.gaitWeight ?? 0;

    addParticle(finalPoint, colorA, colorB, {
        size: Math.min((options.size ?? M.random(0.78, 1.16)) * 1.42, 1.85),
        alpha: Math.min((options.alpha ?? M.random(0.78, 0.98)) * 1.16, 1.0),
        glow: Math.min((options.glow ?? M.random(0.52, 0.82)) * 1.12, 1.0),
        sparkle: options.sparkle ?? M.random(0.30, 0.75),
        mixMin: Math.min(options.mixMin ?? 0.18, 0.08),
        mixMax: Math.min(options.mixMax ?? 0.92, 0.66),
        delay: options.delay ?? M.random(0, 0.48),
        pose: catPoseBeforeKneeling(finalPoint, part, gaitWeight),
        part,
        gaitWeight,
        type: 1
    });
}

function sampleCatEllipsoid(center, radii, count, palette = {}, animation = {}) {
    const colorA = palette.colorA ?? "#62586f";
    const colorB = palette.colorB ?? "#c5b4ca";

    for (let i = 0; i < count; i++) {
        const direction = M.randomDirection();
        const point = new THREE.Vector3(
            center.x + direction.x * radii.x,
            center.y + direction.y * radii.y,
            center.z + direction.z * radii.z
        );

        const gaitWeight = animation.gaitWeight ?? M.clamp(0.5 - direction.y * 0.5, 0, 1);
        const part = animation.part ?? palette.part;

        addCatParticle(point, colorA, colorB, {
            size: M.random(0.66, 1.02),
            alpha: M.random(0.72, 0.96),
            glow: M.random(0.36, 0.68),
            sparkle: M.random(0.25, 0.68),
            mixMin: 0.12,
            mixMax: 0.9,
            part,
            gaitWeight
        });
    }
}

function sampleCatTube(points, radius, count, palette = {}, animation = {}) {
    const curve = new THREE.CatmullRomCurve3(points);
    const colorA = palette.colorA ?? "#81758e";
    const colorB = palette.colorB ?? "#eddaea";

    for (let i = 0; i < count; i++) {
        const t = (i + Math.random() * 0.7) / count;
        const center = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();
        const helper = Math.abs(tangent.y) > 0.88 ? AXIS_X : AXIS_Y;
        const normal = new THREE.Vector3().crossVectors(tangent, helper).normalize();
        const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();
        const angle = M.random(0, Math.PI * 2);
        const r = radius * Math.sqrt(Math.random());

        const point = center.clone()
            .addScaledVector(normal, Math.cos(angle) * r)
            .addScaledVector(binormal, Math.sin(angle) * r);

        const animatedPart = animation.part ?? palette.part;
        addCatParticle(point, colorA, colorB, {
            size: M.random(0.64, 0.96),
            alpha: M.random(0.70, 0.94),
            glow: M.random(0.34, 0.62),
            sparkle: M.random(0.24, 0.62),
            part: animatedPart,
            gaitWeight: animatedPart !== undefined
                ? (animation.gaitWeight ?? t)
                : 0
        });
    }
}

function sampleCatEar(centerX, count, inner = false) {
    const baseY = inner ? 3.02 : 2.98;
    const height = inner ? 0.31 : 0.49;
    const baseWidth = inner ? 0.105 : 0.235;
    const centerZ = inner ? 0.34 : 0.18;

    for (let i = 0; i < count; i++) {
        const t = M.random(0.02, 0.98);
        const angle = M.random(0, Math.PI * 2);
        const radius = baseWidth * (1 - t) * Math.sqrt(Math.random());
        const point = new THREE.Vector3(
            centerX + Math.cos(angle) * radius,
            baseY + t * height,
            centerZ + Math.sin(angle) * radius * 0.45
        );

        addCatParticle(
            point,
            inner ? "#bb789a" : "#7f718d",
            inner ? "#ffd0e2" : "#eddaea",
            { size: M.random(0.62, 0.91), glow: inner ? 0.62 : 0.4 }
        );
    }
}

function createCatFaceDetails() {
    // Layered eyes: sockets, irises, pupils and catchlights sit at different depths.
    for (const side of [-1, 1]) {
        const eyeX = CAT.centerX + side * 0.19;

        sampleCatEllipsoid(
            new THREE.Vector3(eyeX, 2.72, 0.465),
            new THREE.Vector3(0.092, 0.125, 0.058),
            STATE.mobile ? 55 : 82,
            { colorA: "#34283f", colorB: "#725a78" , part: CAT_PART.EYES }
        );

        sampleCatEllipsoid(
            new THREE.Vector3(eyeX, 2.72, 0.515),
            new THREE.Vector3(0.050, 0.080, 0.034),
            STATE.mobile ? 38 : 58,
            { colorA: "#956182", colorB: "#e5a9c6" , part: CAT_PART.EYES }
        );

        sampleCatEllipsoid(
            new THREE.Vector3(eyeX, 2.72, 0.544),
            new THREE.Vector3(0.020, 0.057, 0.018),
            STATE.mobile ? 28 : 42,
            { colorA: "#211b2b", colorB: "#59455f" , part: CAT_PART.EYES }
        );

        // A pair of small reflections makes the eyes look wet and rounded.
        sampleCatEllipsoid(
            new THREE.Vector3(eyeX - 0.014, 2.753, 0.563),
            new THREE.Vector3(0.013, 0.020, 0.010),
            18,
            { colorA: "#fff0f5", colorB: "#ffffff" , part: CAT_PART.EYES }
        );
        sampleCatEllipsoid(
            new THREE.Vector3(eyeX + 0.018, 2.695, 0.559),
            new THREE.Vector3(0.007, 0.010, 0.008),
            8,
            { colorA: "#f4c8dc", colorB: "#fff1f7" , part: CAT_PART.EYES }
        );

        // Soft raised eyebrows follow the curvature of the forehead.
        sampleCatTube([
            new THREE.Vector3(eyeX - side * 0.105, 2.885, 0.46),
            new THREE.Vector3(eyeX, 2.925, 0.49),
            new THREE.Vector3(eyeX + side * 0.095, 2.89, 0.46)
        ], 0.018, STATE.mobile ? 22 : 34, {
            colorA: "#76647e",
            colorB: "#e0c9df"
        });

        // Separate rounded cheek/muzzle pads add a real front-to-back profile.
        sampleCatEllipsoid(
            new THREE.Vector3(CAT.centerX + side * 0.082, 2.475, 0.485),
            new THREE.Vector3(0.135, 0.095, 0.085),
            STATE.mobile ? 48 : 72,
            { colorA: "#a58fa8", colorB: "#f2e1ee" }
        );

        // Whisker follicles and three gently curved whiskers on each cheek.
        for (let dot = 0; dot < 3; dot++) {
            sampleCatEllipsoid(
                new THREE.Vector3(
                    CAT.centerX + side * (0.16 + dot * 0.035),
                    2.48 - dot * 0.035,
                    0.563
                ),
                new THREE.Vector3(0.012, 0.012, 0.010),
                8,
                { colorA: "#71576f", colorB: "#d9bfd1" }
            );
        }

        for (let whisker = 0; whisker < 3; whisker++) {
            const y = 2.47 + whisker * 0.055;
            const x0 = CAT.centerX + side * 0.19;
            const x1 = CAT.centerX + side * (0.72 + whisker * 0.06);

            sampleCatTube([
                new THREE.Vector3(x0, y, 0.55),
                new THREE.Vector3((x0 + x1) * 0.5, y + (whisker - 1) * 0.055, 0.59),
                new THREE.Vector3(x1, y + (whisker - 1) * 0.10, 0.49)
            ], 0.010, STATE.mobile ? 16 : 24, {
                colorA: "#c9b3cb",
                colorB: "#fff0f6"
            });
        }
    }

    // Rounded nose bridge: a soft volume connecting the brow and muzzle.
    sampleCatEllipsoid(
        new THREE.Vector3(CAT.centerX, 2.595, 0.445),
        new THREE.Vector3(0.075, 0.145, 0.105),
        STATE.mobile ? 58 : 86,
        { colorA: "#94829e", colorB: "#ead9e9" }
    );

    // Small triangular rose nose, built as a shallow 3D particle surface.
    for (let row = 0; row < 8; row++) {
        const t = row / 7;
        const y = 2.565 - t * 0.060;
        const halfWidth = 0.042 * (1 - t) + 0.005;

        for (let col = 0; col < 7; col++) {
            const u = col / 6 * 2 - 1;
            const point = new THREE.Vector3(
                CAT.centerX + u * halfWidth,
                y,
                0.575 + (1 - Math.abs(u)) * 0.018
            );
            addCatParticle(point, "#a94e78", "#ffd0e2", {
                size: M.random(0.70, 0.98),
                alpha: 0.98,
                glow: 0.65,
                sparkle: 0.38
            });
        }
    }

    // Philtrum and two curved mouth corners, set slightly behind the nose.
    sampleCatTube([
        new THREE.Vector3(CAT.centerX, 2.515, 0.57),
        new THREE.Vector3(CAT.centerX, 2.475, 0.575)
    ], 0.010, 18, { colorA: "#594457", colorB: "#b98ba9" });

    for (const side of [-1, 1]) {
        sampleCatTube([
            new THREE.Vector3(CAT.centerX, 2.475, 0.575),
            new THREE.Vector3(CAT.centerX + side * 0.055, 2.435, 0.57),
            new THREE.Vector3(CAT.centerX + side * 0.11, 2.465, 0.555)
        ], 0.010, 22, { colorA: "#594457", colorB: "#c08da9" });
    }

    // Tiny forehead tuft and soft cheek fur tufts.
    sampleCatTube([
        new THREE.Vector3(CAT.centerX - 0.10, 3.045, 0.36),
        new THREE.Vector3(CAT.centerX - 0.035, 3.12, 0.40),
        new THREE.Vector3(CAT.centerX + 0.025, 3.045, 0.40)
    ], 0.035, STATE.mobile ? 32 : 48, {
        colorA: "#81718d",
        colorB: "#f3e2ef"
    });

    for (const side of [-1, 1]) {
        for (let tuft = 0; tuft < 3; tuft++) {
            sampleCatTube([
                new THREE.Vector3(CAT.centerX + side * 0.36, 2.49 + tuft * 0.045, 0.34),
                new THREE.Vector3(CAT.centerX + side * 0.48, 2.53 + tuft * 0.045, 0.39),
                new THREE.Vector3(CAT.centerX + side * 0.56, 2.48 + tuft * 0.045, 0.34)
            ], 0.014, 12, {
                colorA: "#9b879f",
                colorB: "#ead7e8"
            });
        }
    }
}

function buildParticleCat() {
    const bodyCount = STATE.mobile ? 560 : 820;
    const headCount = STATE.mobile ? 620 : 900;
    const limbCount = STATE.mobile ? 135 : 210;

    // Seated torso and rounded head.
    sampleCatEllipsoid(
        new THREE.Vector3(-3.42, 1.52, 0.02),
        new THREE.Vector3(0.58, 0.88, 0.42),
        bodyCount,
        { colorA: "#62586f", colorB: "#c7b8ce" }
    );

    sampleCatEllipsoid(
        new THREE.Vector3(CAT.centerX, CAT.faceY, 0.08),
        new THREE.Vector3(0.49, 0.50, 0.40),
        headCount,
        { colorA: "#71647e", colorB: "#d4c4d9" },
        { part: CAT_PART.HEAD, gaitWeight: 0 }
    );

    // Soft chest and muzzle.
    sampleCatEllipsoid(
        new THREE.Vector3(-3.20, 1.70, 0.385),
        new THREE.Vector3(0.30, 0.48, 0.095),
        STATE.mobile ? 135 : 205,
        { colorA: "#957e9a", colorB: "#e5d1e1" }
    );

    sampleCatEllipsoid(
        new THREE.Vector3(CAT.centerX, 2.48, 0.40),
        new THREE.Vector3(0.24, 0.16, 0.13),
        STATE.mobile ? 105 : 160,
        { colorA: "#9b849e", colorB: "#e9d7e6" }
    );

    // Pointed ears with rose-colored inner surfaces.
    sampleCatEar(CAT.centerX - 0.31, STATE.mobile ? 70 : 105, false);
    sampleCatEar(CAT.centerX + 0.31, STATE.mobile ? 70 : 105, false);
    sampleCatEar(CAT.centerX - 0.31, STATE.mobile ? 32 : 48, true);
    sampleCatEar(CAT.centerX + 0.31, STATE.mobile ? 32 : 48, true);

    // Folded hind legs and paws: this is the kneeling pose.
    sampleCatEllipsoid(
        new THREE.Vector3(-3.77, 0.78, 0.22),
        new THREE.Vector3(0.43, 0.37, 0.29),
        limbCount,
        { colorA: "#776b84", colorB: "#d8c6dc" },
        { part: CAT_PART.LEFT_LEG }
    );
    sampleCatEllipsoid(
        new THREE.Vector3(-3.77, 0.78, -0.22),
        new THREE.Vector3(0.43, 0.37, 0.29),
        limbCount,
        { colorA: "#776b84", colorB: "#d8c6dc" },
        { part: CAT_PART.RIGHT_LEG }
    );
    sampleCatEllipsoid(
        new THREE.Vector3(-3.30, 0.37, 0.25),
        new THREE.Vector3(0.30, 0.15, 0.22),
        STATE.mobile ? 70 : 105,
        { colorA: "#9d8ba1", colorB: "#f3dce7" },
        { part: CAT_PART.LEFT_LEG, gaitWeight: 1 }
    );
    sampleCatEllipsoid(
        new THREE.Vector3(-3.30, 0.37, -0.25),
        new THREE.Vector3(0.30, 0.15, 0.22),
        STATE.mobile ? 70 : 105,
        { colorA: "#9d8ba1", colorB: "#f3dce7" },
        { part: CAT_PART.RIGHT_LEG, gaitWeight: 1 }
    );

    // Forelegs extend toward the bouquet, as if presenting it.
    for (const side of [-1, 1]) {
        const armPart = side > 0 ? CAT_PART.LEFT_ARM : CAT_PART.RIGHT_ARM;

        sampleCatTube([
            new THREE.Vector3(-3.12, 2.02, side * 0.23),
            new THREE.Vector3(-2.85, 1.77, side * 0.28),
            new THREE.Vector3(-2.52, 1.53, side * 0.31)
        ], 0.135, STATE.mobile ? 90 : 135, {}, { part: armPart });

        sampleCatEllipsoid(
            new THREE.Vector3(-2.43, 1.50 + side * 0.045, side * 0.31),
            new THREE.Vector3(0.22, 0.14, 0.19),
            STATE.mobile ? 68 : 100,
            { colorA: "#a18ca6", colorB: "#f8dce9" },
            { part: armPart, gaitWeight: 1 }
        );

        // Pink paw pads facing forward.
        sampleCatEllipsoid(
            new THREE.Vector3(-2.34, 1.50 + side * 0.045, side * 0.31 + 0.16),
            new THREE.Vector3(0.075, 0.055, 0.022),
            18,
            { colorA: "#c47b9b", colorB: "#ffd2e1" },
            { part: armPart, gaitWeight: 1 }
        );
    }

    // Curled tail visible behind the body.
    sampleCatTube([
        new THREE.Vector3(-3.78, 1.06, -0.05),
        new THREE.Vector3(-4.28, 0.91, -0.02),
        new THREE.Vector3(-4.70, 1.18, 0.02),
        new THREE.Vector3(-4.75, 1.70, 0.06),
        new THREE.Vector3(-4.43, 1.89, 0.08)
    ], 0.105, STATE.mobile ? 160 : 245, {}, { part: CAT_PART.TAIL });

    createCatFaceDetails();

    // A few brighter fur accents around the cheeks and chest.
    for (let i = 0; i < (STATE.mobile ? 55 : 85); i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const point = new THREE.Vector3(
            CAT.centerX + side * M.random(0.28, 0.43),
            M.random(2.38, 2.62),
            M.random(0.35, 0.47)
        );
        addCatParticle(point, "#c7a9bd", "#fff0f5", {
            size: M.random(0.56, 0.78),
            alpha: M.random(0.55, 0.78),
            glow: 0.52,
            sparkle: 0.38
        });
    }
}


/* ============================================================
   18. AMBIENT FIREFLIES
============================================================ */

function createAmbientFireflies() {
    const count = STATE.mobile ? 180 : 300;

    const palettes = [
        ["#7f3455", "#ed91b5"],
        ["#583b83", "#b99aea"],
        ["#8b642d", "#f0cf7e"],
        ["#873c68", "#eaa3d0"],
        ["#3c6750", "#9fd2a1"],
        ["#873f48", "#f0a5a9"]
    ];

    for (let i = 0; i < count; i++) {
        const p = new THREE.Vector3(
            M.random(-4.1, 4.1),
            M.random(0.8, 7.1),
            M.random(-2.0, 2.0)
        );

        const palette = palettes[i % palettes.length];

        addParticle(p, palette[0], palette[1], {
            size: M.random(0.52, 0.82),
            alpha: M.random(0.35, 0.68),
            glow: M.random(0.7, 1),
            sparkle: M.random(0.7, 1),
            mixMin: 0.2,
            mixMax: 0.95,
            delay: -M.random(0.3, 0.8),
            type: 2
        });
    }
}


/* ============================================================
   18. FIVE FLOWERS — TRUE 3D ARRANGEMENT
============================================================ */

function getFlowerLayout() {
    return [
        {
            center: new THREE.Vector3(0.0, 5.63, 0.92),
            normal: new THREE.Vector3(0.05, 0.07, 1.0),
            scale: 0.87,
            roll: 0.05,
            baseX: 0.015,
            baseZ: 0.03,
            seed: 0.4,
            delay: 0.00
        },

        {
            center: new THREE.Vector3(-1.48, 5.18, 0.22),
            normal: new THREE.Vector3(-0.86, 0.17, 0.50),
            scale: 0.78,
            roll: -0.20,
            baseX: -0.075,
            baseZ: 0.05,
            seed: 1.3,
            delay: 0.20
        },

        {
            center: new THREE.Vector3(1.48, 5.24, 0.15),
            normal: new THREE.Vector3(0.86, 0.18, 0.49),
            scale: 0.80,
            roll: 0.20,
            baseX: 0.075,
            baseZ: 0.035,
            seed: 2.1,
            delay: 0.40
        },

        {
            center: new THREE.Vector3(-0.82, 6.25, -0.83),
            normal: new THREE.Vector3(-0.70, 0.40, -0.58),
            scale: 0.70,
            roll: 0.55,
            baseX: -0.035,
            baseZ: -0.065,
            seed: 3.0,
            delay: 0.56
        },

        {
            center: new THREE.Vector3(0.85, 6.30, -0.88),
            normal: new THREE.Vector3(0.70, 0.43, -0.56),
            scale: 0.72,
            roll: -0.48,
            baseX: 0.04,
            baseZ: -0.075,
            seed: 4.1,
            delay: 0.72
        }
    ];
}


/* ============================================================
   19. BUILD THE COMPLETE BOUQUET
============================================================ */

function buildBouquet() {
    const flowers = getFlowerLayout();

    for (const spec of flowers) {
        spec.quaternion = createFlowerQuaternion(
            spec.normal,
            spec.roll
        );

        spec.head = transformFlowerPoint(
            spec,
            new THREE.Vector3(0, -0.28, -0.04)
        );
    }

    // Connected stems and leaves.
    for (let i = 0; i < flowers.length; i++) {
        const spec = flowers[i];
        const curve = createStemCurve(spec);

        createStem(curve, spec.delay);
        createLeaves(curve, spec.delay, i);
    }

    // Paper sleeve and ribbon.
    createWrappingPaper();
    createTie();

    // Five flower heads.
    for (const spec of flowers) {
        activeFlower = {
            center: spec.center.clone(),
            scale: spec.scale,
            quaternion: spec.quaternion.clone(),
            seed: spec.seed
        };

        createFlowerPetals(spec.delay);
        createFlowerCenter(spec.delay);
    }

    activeFlower = null;

    // Floating lights.
    createAmbientFireflies();
}


/* ============================================================
   20. FIREFLY VERTEX SHADER
============================================================ */

function createParticleMaterial() {
    const vertexShader = `
        attribute vec3 aStart;
        attribute vec3 aPose;
        attribute vec4 aParams;
        attribute vec4 aMotion;
        attribute vec4 aExtras;
        attribute vec3 aRed;
        attribute vec3 aPink;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uMobileOffset;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlicker;
        varying float vGlow;
        varying float vSparkle;

        void main() {
            float aType = aParams.x;
            float aColorMix = aParams.y;
            float aSize = aParams.z;
            float aAlpha = aParams.w;
            float aDelay = aMotion.x;
            float aPhase = aMotion.y;
            float aGlow = aMotion.z;
            float aPulse = aMotion.w;
            float aSparkle = aExtras.x;
            float aPart = aExtras.y;
            float aGaitWeight = aExtras.z;
            // Particle roles: 0 = bouquet, 1 = cat, 2 = ambient firefly.
            float isCat = step(0.5, aType) * (1.0 - step(1.5, aType));
            float isAmbient = step(1.5, aType);
            float isBouquet = 1.0 - step(0.5, aType);

            // The cat forms beyond the left edge, walks in with a diagonal gait,
            // kneels to present the bouquet, then runs back to the same corner.
            float catAssembly = smoothstep(
                1.25 + aDelay,
                2.35 + aDelay,
                uTime
            );

            const float CAT_TRAVEL = 4.80;
            float mobileOffset = uMobileOffset;
            // On portrait screens, the original exit corner sits outside the
            // narrow horizontal view. Keep the full entrance, but use a nearer
            // safe dance corner only for the return journey on mobile.
            float returnTravel = mix(CAT_TRAVEL, 0.75, step(0.5, mobileOffset));
            float walkIn = smoothstep(2.25, 7.20, uTime);
            float kneel = smoothstep(7.05, 8.05, uTime);

            // The full bouquet has appeared by about 10.2 seconds.
            // Departure at 20.25 leaves it on screen for at least ten seconds.
            float bouquetAssembly = smoothstep(
                8.00 + aDelay,
                9.20 + aDelay,
                uTime
            );

            float departure = smoothstep(20.25, 20.95, uTime);
            float returnProgress = smoothstep(20.80, 23.40, uTime);

            float approachActive =
                smoothstep(2.25, 2.75, uTime) *
                (1.0 - smoothstep(6.72, 7.25, uTime));

            float returnActive =
                smoothstep(20.55, 20.95, uTime) *
                (1.0 - smoothstep(23.05, 23.48, uTime));

            float gaitActive = max(approachActive, returnActive);
            // Keep the rhythm continuous, then make the return slightly quicker.
            float gaitTime = uTime * 7.0 + max(0.0, uTime - 20.65) * 2.2;
            float runStride = mix(1.0, 1.12, returnActive);

            float isLeftArm = 1.0 - step(0.1, abs(aPart - 1.0));
            float isRightArm = 1.0 - step(0.1, abs(aPart - 2.0));
            float isLeftLeg = 1.0 - step(0.1, abs(aPart - 3.0));
            float isRightLeg = 1.0 - step(0.1, abs(aPart - 4.0));
            float isArm = isLeftArm + isRightArm;
            float isLeg = isLeftLeg + isRightLeg;
            float isTail = 1.0 - step(0.1, abs(aPart - 5.0));
            float isHead = step(5.5, aPart) * (1.0 - step(7.5, aPart));
            float isEyes = 1.0 - step(0.1, abs(aPart - 7.0));
            float isFace = max(isHead, isEyes);

            // Left arm moves with right leg; right arm moves with left leg.
            float diagonalPhase = (isLeftArm + isRightLeg > 0.5)
                ? 0.0 : 3.14159265;
            float legCycle = gaitTime + diagonalPhase;
            float swing = sin(legCycle);
            float footLift = max(0.0, cos(legCycle));

            vec3 walkingTarget = aPose + vec3(CAT_TRAVEL * walkIn, 0.0, 0.0);

            // Shoulder and hip pivots travel with the torso from the corner.
            vec2 shoulder = vec2(
                -3.074 + mobileOffset - CAT_TRAVEL * (1.0 - walkIn),
                2.094
            );
            vec2 hip = vec2(
                -3.854 + mobileOffset - CAT_TRAVEL * (1.0 - walkIn),
                0.606
            );

            // Small, coordinated arm and leg arcs. The return is quicker and wider.
            float armAngle = swing * 0.54 * runStride * aGaitWeight * gaitActive;
            vec2 armOffset = walkingTarget.xy - shoulder;
            vec2 rotatedArm = shoulder + vec2(
                armOffset.x * cos(armAngle) - armOffset.y * sin(armAngle),
                armOffset.x * sin(armAngle) + armOffset.y * cos(armAngle)
            );
            walkingTarget.xy = mix(walkingTarget.xy, rotatedArm, isArm);

            float legAngle = -swing * 0.50 * runStride * aGaitWeight * gaitActive;
            vec2 legOffset = walkingTarget.xy - hip;
            vec2 rotatedLeg = hip + vec2(
                legOffset.x * cos(legAngle) - legOffset.y * sin(legAngle),
                legOffset.x * sin(legAngle) + legOffset.y * cos(legAngle)
            );
            walkingTarget.xy = mix(walkingTarget.xy, rotatedLeg, isLeg);
            walkingTarget.y += footLift * mix(0.13, 0.23, returnActive)
                * aGaitWeight * gaitActive * isLeg;

            // Gentle torso bounce, head counter-balance and tail motion.
            walkingTarget.y += sin(gaitTime * 2.0) * 0.032 * gaitActive
                * (1.0 - isArm) * (1.0 - isLeg);
            walkingTarget.y += sin(gaitTime * 2.0 + 0.7) * 0.020 * gaitActive * isFace;
            walkingTarget.z += sin(gaitTime * 0.7) * 0.13 * gaitActive * isTail * aGaitWeight;
            walkingTarget.z += sin(gaitTime * 0.5) * 0.035 * gaitActive * isFace;

            // The head nods very slightly while walking and dips toward the flowers.
            float presentationLook = smoothstep(7.20, 8.10, uTime)
                * (1.0 - smoothstep(20.25, 21.05, uTime));
            float headNod = sin(gaitTime * 1.8 + 0.8) * 0.035 * gaitActive
                + 0.055 * presentationLook;
            vec2 headPivot = vec2(
                -3.35 + mobileOffset - CAT_TRAVEL * (1.0 - walkIn),
                2.55
            );
            vec2 headOffset = walkingTarget.xy - headPivot;
            vec2 noddedHead = headPivot + vec2(
                headOffset.x * cos(headNod) - headOffset.y * sin(headNod),
                headOffset.x * sin(headNod) + headOffset.y * cos(headNod)
            );
            walkingTarget.xy = mix(walkingTarget.xy, noddedHead, isFace);

            // Three-quarter profile while entering, front-facing for the gift,
            // then turn left to run away along the same route.
            float incomingYaw = 1.02 * (1.0 - smoothstep(5.95, 7.20, uTime));

            // Keep the exit turn fully side-on toward the original corner.
            // Unlike the old fade-back-to-front rotation, this heading is held
            // after arrival so the cat does not drift sideways at the end.
            // Begin the dance after the return walk has fully finished.
            // The root stays planted; only the limbs and upper body groove.
            float cornerDance = smoothstep(23.45, 24.05, uTime);
            float danceClock = max(0.0, uTime - 23.45) * 5.0;
            float outgoingYaw = -0.58 * smoothstep(20.30, 21.10, uTime);
            // A visible but graceful in-place turn: hips and shoulders rotate
            // left/right while the later face correction keeps the muzzle to camera.
            float cornerYaw = (
                0.30 * sin(danceClock * 0.43) +
                0.12 * sin(danceClock * 0.86 + 0.55)
            ) * cornerDance;
            float yaw = incomingYaw + outgoingYaw + cornerYaw;

            float approachRootX = -3.35 + mobileOffset - CAT_TRAVEL * (1.0 - walkIn);
            float rootX = approachRootX - returnTravel * returnProgress;
            vec3 approachRoot = vec3(approachRootX, 1.65, 0.0);
            vec3 root = vec3(rootX, 1.65, 0.0);

            // Keep the particle offsets anchored to the presentation pose.
            // Translate that already-animated pose back to the corner, instead
            // of rebuilding it from static positions (which caused foot sliding).
            vec3 relativeCat = walkingTarget - approachRoot;
            walkingTarget = root + vec3(
                cos(yaw) * relativeCat.x + sin(yaw) * relativeCat.z,
                relativeCat.y,
                -sin(yaw) * relativeCat.x + cos(yaw) * relativeCat.z
            );

            float kneelEase = kneel * kneel * (3.0 - 2.0 * kneel);
            kneelEase *= (1.0 - departure);
            vec3 catTarget = mix(walkingTarget, position, kneelEase);

            // Soft natural blinking continues while the cat presents the bouquet.
            float blinkClock = mod(uTime + 1.15, 5.8);
            float blink = smoothstep(0.0, 0.035, blinkClock)
                * (1.0 - smoothstep(0.10, 0.16, blinkClock));
            catTarget.y = mix(
                catTarget.y,
                2.72 + (catTarget.y - 2.72) * 0.12,
                blink * isEyes
            );

            // Tiny breathing and tail movement remain visible during the gift hold.
            float giftHold = smoothstep(8.0, 8.4, uTime)
                * (1.0 - smoothstep(20.25, 20.95, uTime));
            catTarget.y += sin(uTime * 1.15 + aPhase) * 0.012
                * giftHold * isFace;
            catTarget.z += sin(uTime * 1.05 + aPhase) * 0.045
                * giftHold * isTail;

            // While holding the bouquet, the head makes a tiny curious dip
            // and returns to neutral, so the character does not look frozen.
            vec2 giftHeadPivot = vec2(-3.35 + mobileOffset, 2.55);
            float giftHeadNod = 0.008 * sin(uTime * 0.82 + aPhase)
                + 0.014 * sin(uTime * 0.43 + 0.4);
            vec2 giftHeadOffset = catTarget.xy - giftHeadPivot;
            vec2 giftHeadTurned = giftHeadPivot + vec2(
                giftHeadOffset.x * cos(giftHeadNod) - giftHeadOffset.y * sin(giftHeadNod),
                giftHeadOffset.x * sin(giftHeadNod) + giftHeadOffset.y * cos(giftHeadNod)
            );
            catTarget.xy = mix(catTarget.xy, giftHeadTurned, giftHold * isFace);

            // The same live, gait-animated particle pose now travels all the way
            // back to the original corner. The feet and arms are not replaced
            // by static targets, so every return step remains visible.

            // FULL-BODY SHAKE DANCE: a clear dance phrase, not a walk cycle.
            // The tempo is slower and more readable, with turns, waist bends,
            // alternating hip accents and separate shoulder/arm gestures.
            float danceSeconds = max(0.0, uTime - 23.45);
            float shakeBlend = smoothstep(0.20, 1.35, danceSeconds);
            float shakeBeat = danceClock * 1.55;
            float shakeWave = sin(shakeBeat);
            float fastShake = sin(shakeBeat * 2.0 + 0.45);
            float softBounce = 0.5 + 0.5 * cos(shakeBeat * 2.0);
            float longGroove = sin(shakeBeat * 0.5 + 0.35);

            float isTorso = 1.0 - max(max(isArm, isLeg), max(isTail, isFace));
            float upperBody = max(isTorso, isArm);
            float danceWeight = cornerDance * shakeBlend;

            // Side-to-side waist roll: hips lead, then the chest follows.
            vec2 hipPivot = vec2(root.x, 1.42);
            vec2 torsoOffset = catTarget.xy - hipPivot;
            float torsoTwist = 0.22 * shakeWave + 0.075 * fastShake;
            vec2 torsoTwisted = hipPivot + vec2(
                torsoOffset.x * cos(torsoTwist) - torsoOffset.y * sin(torsoTwist),
                torsoOffset.x * sin(torsoTwist) + torsoOffset.y * cos(torsoTwist)
            );
            catTarget.xy = mix(
                catTarget.xy,
                torsoTwisted,
                danceWeight * upperBody
            );

            // A real 3D waist bend and straighten: rotate the upper body in Y/Z
            // around the hips, leaning forward then returning upright on the beat.
            float waistBend = 0.23 * sin(shakeBeat * 0.5 + 0.7)
                + 0.075 * sin(shakeBeat + 0.25);
            vec2 waistOffset = vec2(catTarget.y - 1.42, catTarget.z);
            vec2 waistBent = vec2(
                waistOffset.x * cos(waistBend) - waistOffset.y * sin(waistBend),
                waistOffset.x * sin(waistBend) + waistOffset.y * cos(waistBend)
            );
            catTarget.y = mix(
                catTarget.y,
                1.42 + waistBent.x,
                danceWeight * upperBody
            );
            catTarget.z = mix(
                catTarget.z,
                waistBent.y,
                danceWeight * upperBody
            );

            // The pelvis shifts to one side while the chest counterbalances it.
            catTarget.x += danceWeight * (
                0.18 * shakeWave + 0.055 * longGroove
            ) * isTorso;
            catTarget.z += danceWeight * 0.095 * fastShake * isTorso;
            catTarget.y += danceWeight * 0.065 * softBounce * isTorso;

            // The arms open, cross slightly inward, then lift in alternating waves.
            vec2 danceShoulder = vec2(root.x + cos(yaw) * 0.276, 2.094);
            float leftArmWave = sin(shakeBeat + 0.25);
            float rightArmWave = sin(shakeBeat + 3.39159265);
            float leftArmAngle = 0.20 + 0.43 * leftArmWave + 0.12 * longGroove;
            float rightArmAngle = 0.20 + 0.43 * rightArmWave - 0.12 * longGroove;

            vec2 leftArmOffset = catTarget.xy - danceShoulder;
            vec2 leftArmShaken = danceShoulder + vec2(
                leftArmOffset.x * cos(leftArmAngle) - leftArmOffset.y * sin(leftArmAngle),
                leftArmOffset.x * sin(leftArmAngle) + leftArmOffset.y * cos(leftArmAngle)
            );
            catTarget.xy = mix(
                catTarget.xy,
                leftArmShaken,
                cornerDance * shakeBlend * isLeftArm * aGaitWeight
            );

            vec2 rightArmOffset = catTarget.xy - danceShoulder;
            vec2 rightArmShaken = danceShoulder + vec2(
                rightArmOffset.x * cos(rightArmAngle) - rightArmOffset.y * sin(rightArmAngle),
                rightArmOffset.x * sin(rightArmAngle) + rightArmOffset.y * cos(rightArmAngle)
            );
            catTarget.xy = mix(
                catTarget.xy,
                rightArmShaken,
                cornerDance * shakeBlend * isRightArm * aGaitWeight
            );

            catTarget.y += danceWeight * aGaitWeight * (
                0.075 * (0.5 + 0.5 * leftArmWave) * isLeftArm +
                0.075 * (0.5 + 0.5 * rightArmWave) * isRightArm
            );
            catTarget.z += danceWeight * aGaitWeight * (
                0.095 * cos(shakeBeat + 0.25) * isLeftArm -
                0.095 * cos(shakeBeat + 3.39159265) * isRightArm
            );

            // Dance steps: alternate toe taps and small outward foot flicks.
            // Feet stay near their planted spots, so this reads as dancing.
            float leftHeelTap = max(0.0, sin(shakeBeat + 0.35));
            float rightHeelTap = max(0.0, sin(shakeBeat + 3.49159265));
            catTarget.y += danceWeight * aGaitWeight * (
                0.085 * leftHeelTap * isLeftLeg +
                0.085 * rightHeelTap * isRightLeg
            );
            catTarget.x += danceWeight * aGaitWeight * (
                0.055 * sin(shakeBeat + 0.35) * isLeftLeg -
                0.055 * sin(shakeBeat + 3.49159265) * isRightLeg
            );
            catTarget.z += danceWeight * aGaitWeight * (
                0.052 * cos(shakeBeat + 0.35) * isLeftLeg -
                0.052 * cos(shakeBeat + 3.49159265) * isRightLeg
            );

            // A little shoulder roll adds a finished, animated silhouette.
            catTarget.x += danceWeight * 0.045 * longGroove * isTorso;

            // The head stays nearly still and camera-facing while the body dances.
            catTarget.y += danceWeight * 0.003 * shakeWave * isFace;
            catTarget.x += danceWeight * 0.002 * fastShake * isFace;
            catTarget.z += danceWeight * 0.002 * shakeWave * isFace;

            // A lively tail swish completes the shake rhythm.
            catTarget.z += cornerDance * shakeBlend * 0.205
                * sin(shakeBeat * 1.35 + aPhase) * aGaitWeight * isTail;
            catTarget.y += cornerDance * shakeBlend * 0.042
                * cos(shakeBeat * 1.35 + aPhase) * aGaitWeight * isTail;

            // Slightly tighten the dance silhouette on portrait screens while
            // keeping the cat planted at its mobile-safe corner.
            float mobileDanceScale = mix(1.0, 0.90, step(0.5, mobileOffset));
            catTarget.x = mix(
                catTarget.x,
                root.x + (catTarget.x - root.x) * mobileDanceScale,
                cornerDance
            );

            // Keep the entire face front-facing throughout entry, presentation,
            // exit and dancing. Rotate facial particles back around the actual
            // head centre, not around the body's feet/root, so the muzzle does
            // not slide sideways when the body turns toward the corner.
            vec2 faceCenter = vec2(
                root.x + sin(yaw) * 0.08,
                root.z + cos(yaw) * 0.08
            );
            vec2 faceOffset = vec2(
                catTarget.x - faceCenter.x,
                catTarget.z - faceCenter.y
            );
            vec2 faceFront = vec2(
                cos(yaw) * faceOffset.x - sin(yaw) * faceOffset.y,
                sin(yaw) * faceOffset.x + cos(yaw) * faceOffset.y
            );
            catTarget.x = mix(
                catTarget.x,
                faceCenter.x + faceFront.x,
                isFace
            );
            catTarget.z = mix(
                catTarget.z,
                faceCenter.y + faceFront.y,
                isFace
            );

            // The bouquet is fully formed at about 10.2s. Two seconds later,
            // the cat gives it a soft two-second admiring glance, then looks
            // back toward the camera while keeping its face front-facing.
            float flowerLook = smoothstep(12.20, 12.42, uTime)
                * (1.0 - smoothstep(14.42, 14.64, uTime));

            // Rotate the face in the image plane only: both eyes and the muzzle
            // remain visible to the camera while the head tips toward the flowers.
            // A smaller rhythmic tilt is layered into the corner dance.
            // Pivot around the live head centre, including after the cat returns
            // to the corner. This keeps the face from orbiting around its old spot.
            vec2 lookPivot = vec2(faceCenter.x, 2.862);

            // A restrained side tilt follows the same beat as the shoulders and hips.
            float danceHeadTilt = 0.030 * sin(shakeBeat * 0.5 + 0.55) * cornerDance;
            float headTilt = -0.145 * flowerLook + danceHeadTilt;
            vec2 lookOffset = catTarget.xy - lookPivot;
            vec2 lookRotated = lookPivot + vec2(
                lookOffset.x * cos(headTilt) - lookOffset.y * sin(headTilt),
                lookOffset.x * sin(headTilt) + lookOffset.y * cos(headTilt)
            );
            catTarget.xy = mix(catTarget.xy, lookRotated, isFace);

            // Tiny synchronized nod and depth sway: visible enough to dance,
            // but deliberately calmer than the torso so the face stays readable.
            catTarget.y += cornerDance * (
                0.010 * sin(shakeBeat + 0.35) +
                0.006 * sin(shakeBeat * 0.5 + 0.8)
            ) * isFace;
            catTarget.z += cornerDance * 0.014
                * sin(shakeBeat * 0.5 + 0.9) * isFace;

            // The pupils glance slightly upward and toward the bouquet center.
            catTarget.x += 0.052 * flowerLook * isEyes;
            catTarget.y += 0.060 * flowerLook * isEyes;

            // The bouquet stays hidden until the cat has finished kneeling.
            float ambientAssembly = smoothstep(
                1.25 + aDelay,
                2.15 + aDelay,
                uTime
            );

            float assembly =
                catAssembly * isCat +
                bouquetAssembly * isBouquet +
                ambientAssembly * isAmbient;

            vec3 finalTarget = mix(position, catTarget, isCat);

            float phase = uTime * 0.58 + aPhase;

            vec3 drift = vec3(
                sin(phase) * 0.18 + sin(phase * 0.43) * 0.055,
                cos(phase * 0.82) * 0.14,
                sin(phase * 1.12) * 0.17
            );

            vec3 floatingPosition = aStart + drift;

            float arc = sin(assembly * 3.14159265) * 0.06;

            vec3 gatheringCurve = vec3(
                sin(aPhase) * arc,
                cos(aPhase * 1.7) * arc,
                sin(aPhase * 0.7) * arc
            );

            vec3 formedPosition = mix(
                floatingPosition,
                finalTarget + gatheringCurve,
                assembly
            );

            formedPosition += vec3(
                sin(uTime * 0.65 + aPhase),
                cos(uTime * 0.52 + aPhase),
                sin(uTime * 0.59 + aPhase * 1.3)
            ) * (0.0018 * assembly);

            vec4 mvPosition =
                modelViewMatrix * vec4(formedPosition, 1.0);

            gl_Position = projectionMatrix * mvPosition;

            float perspective =
                27.0 / max(4.0, -mvPosition.z);

            float catPointScale = mix(1.0, 1.45, isCat);

            gl_PointSize = clamp(
                aSize * catPointScale * uPixelRatio * perspective,
                0.85,
                5.2
            );

            // Each particle keeps its own color.
            vColor = mix(aRed, aPink, aColorMix);

            float breathing = 0.5 + 0.5 * sin(
                uTime * aPulse + aPhase
            );

            float flashWave = max(
                0.0,
                sin(uTime * aPulse * 1.75 + aPhase * 3.7)
            );

            float flash = pow(flashWave, 17.0) * aSparkle;

            vFlicker =
                0.80 +
                0.18 * breathing +
                0.58 * flash;

            vSparkle = flash;
            vGlow = aGlow;

            float ambientVisibility = 0.30 + 0.70 * ambientAssembly;
            // The cat stays on screen after reaching the corner; no fade-out.
            float catVisibility = catAssembly;
            float visibility =
                catVisibility * isCat +
                bouquetAssembly * isBouquet +
                ambientVisibility * isAmbient;

            vAlpha = aAlpha * visibility;
        }
    `;


    /* ========================================================
       21. FIREFLY FRAGMENT SHADER
    ======================================================== */

    const fragmentShader = `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlicker;
        varying float vGlow;
        varying float vSparkle;

        void main() {
            vec2 p = gl_PointCoord - vec2(0.5);
            float r = length(p) * 2.0;

            float core = exp(-r * r * 42.0);
            float halo = exp(-r * r * 5.0);
            float outerHalo = exp(-r * r * 1.8);

            float intensity =
                core * 1.32 +
                halo * 0.72 * vGlow +
                outerHalo * 0.28 * vGlow;

            float alpha = intensity * vAlpha * vFlicker;

            if (alpha < 0.008) discard;

            float brightness =
                1.16 +
                vGlow * 0.68 +
                vSparkle * 0.62;

            vec3 finalColor = vColor * brightness;

            gl_FragColor = vec4(
                finalColor,
                clamp(alpha, 0.0, 0.90)
            );

            #include <colorspace_fragment>
        }
    `;

    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uPixelRatio: { value: renderer.getPixelRatio() },
            uMobileOffset: { value: STATE.mobile ? 0.82 : 0.0 }
        },

        vertexShader,
        fragmentShader,

        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        toneMapped: false
    });
}


/* ============================================================
   22. UPLOAD PARTICLE DATA TO GPU
============================================================ */

function createParticleGeometry() {
    particleGeometry = new THREE.BufferGeometry();

    const paramsData = [];
    const motionData = [];
    const extrasData = [];

    for (let i = 0; i < PARTICLES.type.length; i++) {
        paramsData.push(
            PARTICLES.type[i],
            PARTICLES.colorMix[i],
            PARTICLES.size[i],
            PARTICLES.alpha[i]
        );

        motionData.push(
            PARTICLES.delay[i],
            PARTICLES.phase[i],
            PARTICLES.glow[i],
            PARTICLES.pulse[i]
        );

        extrasData.push(
            PARTICLES.sparkle[i],
            PARTICLES.part?.[i] ?? 0,
            PARTICLES.gaitWeight?.[i] ?? 0,
            0
        );
    }

    const attributes = [
        ["position", PARTICLES.position, 3],
            ["aStart", PARTICLES.start, 3],
            ["aPose", PARTICLES.pose, 3],
            ["aRed", PARTICLES.red, 3],
            ["aPink", PARTICLES.pink, 3],
            ["aParams", paramsData, 4],
            ["aMotion", motionData, 4],
        ["aExtras", extrasData, 4]
    ];

    for (const [name, data, size] of attributes) {
        particleGeometry.setAttribute(
            name,
            new THREE.Float32BufferAttribute(data, size)
        );
    }

    particleGeometry.computeBoundingSphere();

    particleMaterial = createParticleMaterial();

    particlePoints = new THREE.Points(
        particleGeometry,
        particleMaterial
    );

    particlePoints.name = "LiliumFull3DBouquet";
    particlePoints.frustumCulled = false;

    scene.add(particlePoints);
}


/* ============================================================
   23. SCENE
============================================================ */

function createScene() {
    scene = new THREE.Scene();

    scene.background = null;

    scene.fog = new THREE.FogExp2(
        "#10080e",
        0.0065
    );
}


/* ============================================================
   24. CAMERA
============================================================ */

function createCamera() {
    camera = new THREE.PerspectiveCamera(
        STATE.mobile
            ? CONFIG.camera.mobileFov
            : CONFIG.camera.desktopFov,

        window.innerWidth / Math.max(1, window.innerHeight),

        0.1,
        100
    );

    camera.position.copy(
        STATE.mobile
            ? CONFIG.camera.mobile
            : CONFIG.camera.desktop
    );

    const cameraTarget = CONFIG.camera.target.clone();
    if (STATE.mobile) cameraTarget.x += 0.82;
    camera.lookAt(cameraTarget);
}


/* ============================================================
   25. RENDERER
============================================================ */

function createRenderer() {
    renderer = new THREE.WebGLRenderer({
        canvas: DOM.canvas,
        antialias: !STATE.mobile,
        alpha: true,
        premultipliedAlpha: false,
        powerPreference: "high-performance"
    });

    renderer.setPixelRatio(
        Math.min(
            window.devicePixelRatio || 1,
            STATE.mobile
                ? CONFIG.particles.mobilePixelRatio
                : CONFIG.particles.pixelRatio
        )
    );

    renderer.setSize(
        window.innerWidth,
        window.innerHeight,
        false
    );

    renderer.setClearColor(0x000000, 0);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
}


/* ============================================================
   26. ORBIT CONTROLS
============================================================ */

function createControls() {
    controls = new OrbitControls(
        camera,
        renderer.domElement
    );

    controls.target.copy(CONFIG.camera.target);
    if (STATE.mobile) controls.target.x += 0.82;

    controls.enableDamping = true;
    controls.dampingFactor = 0.055;

    controls.enablePan = false;
    controls.enableRotate = true;
    controls.enableZoom = true;

    controls.autoRotate = false;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.8;

    controls.minDistance = 8.0;
    controls.maxDistance = 22;

    controls.maxPolarAngle = Math.PI * 0.94;
    controls.minPolarAngle = Math.PI * 0.06;

    controls.update();

    initialCameraPosition = camera.position.clone();
    initialCameraTarget = controls.target.clone();

    if (DOM.reset) {
        DOM.reset.addEventListener("click", () => {
            camera.position.copy(initialCameraPosition);
            controls.target.copy(initialCameraTarget);
            controls.update();
        });
    }

    if (DOM.zoomIn) {
        DOM.zoomIn.addEventListener("click", () => {
            camera.position
                .sub(controls.target)
                .multiplyScalar(0.88);

            controls.update();
        });
    }

    if (DOM.zoomOut) {
        DOM.zoomOut.addEventListener("click", () => {
            camera.position
                .sub(controls.target)
                .multiplyScalar(1.12);

            controls.update();
        });
    }
}


/* ============================================================
   27. RESIZE
============================================================ */

function onResize() {
    if (!camera || !renderer) return;

    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);

    camera.aspect = width / height;

    const mobileLayout = STATE.mobile || width < 700;
    camera.fov = mobileLayout
        ? CONFIG.camera.mobileFov
        : CONFIG.camera.desktopFov;

    camera.updateProjectionMatrix();

    renderer.setSize(width, height, false);

    renderer.setPixelRatio(
        Math.min(
            window.devicePixelRatio || 1,
            mobileLayout
                ? CONFIG.particles.mobilePixelRatio
                : CONFIG.particles.pixelRatio
        )
    );

    if (particleMaterial) {
        particleMaterial.uniforms.uPixelRatio.value =
            renderer.getPixelRatio();
    }
}


/* ============================================================
   28. PERFORMANCE
============================================================ */

function updatePerformance(delta) {
    STATE.frames++;
    STATE.fpsElapsed += delta;

    if (STATE.fpsElapsed >= 1) {
        if (DOM.performance) {
            DOM.performance.textContent =
                `${Math.round(STATE.frames / STATE.fpsElapsed)} FPS`;
        }

        STATE.frames = 0;
        STATE.fpsElapsed = 0;
    }
}


/* ============================================================
   29. MAIN ANIMATION
============================================================ */

function animate(timestamp) {
    if (!STATE.running) return;

    requestAnimationFrame(animate);

    if (!STATE.previousTime) {
        STATE.previousTime = timestamp;
    }

    const delta = Math.min(
        (timestamp - STATE.previousTime) / 1000,
        0.05
    );

    STATE.previousTime = timestamp;
    STATE.elapsed += delta;

    particleMaterial.uniforms.uTime.value = STATE.elapsed;

    controls.update();

    renderer.render(scene, camera);

    updatePerformance(delta);

    if (DOM.progress) {
        DOM.progress.style.width =
            `${Math.min(100, STATE.elapsed / 3.8 * 100)}%`;
    }

    if (STATE.elapsed > 0.18 && DOM.experience) {
        DOM.experience.classList.add("is-ready");
    }
}


/* ============================================================
   30. ERROR HANDLING
============================================================ */

function showError(error) {
    console.error(
        "LILIUM 3D BOUQUET ERROR:",
        error
    );

    STATE.running = false;

    if (DOM.loading) {
        DOM.loading.style.display = "none";
    }

    if (DOM.error) {
        DOM.error.hidden = false;

        DOM.error.textContent =
            "اجرای صحنه با مشکل مواجه شد. کنسول مرورگر را بررسی کن.";
    }
}


/* ============================================================
   31. INITIALIZATION
============================================================ */

function initialize() {
    try {
        if (!DOM.canvas) {
            throw new Error(
                "Canvas #scene was not found. Check index.html."
            );
        }

        createScene();
        createCamera();
        createRenderer();

        buildParticleCat();
        buildBouquet();

        createParticleGeometry();

        createControls();

        window.addEventListener("resize", onResize);

        renderer.render(scene, camera);

        STATE.elapsed = 0;
        STATE.previousTime = 0;
        STATE.running = true;

        requestAnimationFrame(animate);

    } catch (error) {
        showError(error);
    }
}


/* ============================================================
   32. START
============================================================ */

initialize();
