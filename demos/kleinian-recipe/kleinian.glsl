// =========================================================
// MOD-λ KLEINIAN LIMIT SET RENDERER — gallery copy.
//
// Copied from ~/Code/shader-demos/shaders/kleinian-limit-set/image.glsl
// (sections 1–6 verbatim: complex arithmetic, Möbius maps, Grandma's recipe,
// the mod-λ loxodromic reducer, DE landmarks, reduction policy).
// That shader is based on Igor Zdrowowicz's Grandma's Recipe + mod-λ reducer.
//
// Sections 7–8 (view prewarps, debug shading, mainImage) are replaced below by
// gallery shading: ink on paper.
// =========================================================

uniform vec2  u_traceA;
uniform vec2  u_traceB;
uniform float u_zoom;
uniform vec2  u_center;
uniform float u_tileSize;
uniform vec2  iResolution;
uniform vec3  u_ink;
uniform vec3  u_halo;
uniform vec3  u_paper;
uniform float u_thicknessPx;
uniform float u_pixelRatio;

#define PI 3.14159265358979323846
#define MAX_REDUCTION_STEPS 33

// Debug modes:
//   0 = normal render
//   1 = visualize reduced coordinate
//   2 = visualize DE in pixel units
//   3 = visualize number of reduction steps


// =========================================================
// SECTION 1. COMPLEX / S^2 BOUNDARY MODEL
//
// This section is intentionally the 2D-specific layer.
// For an H^4/S^3 renderer, this whole section is replaced by
// a vec3/S^3 conformal model.
// =========================================================

vec2 C_mul(vec2 a, vec2 b) {
    return vec2(
        a.x * b.x - a.y * b.y,
        a.x * b.y + a.y * b.x
    );
}

vec2 C_div(vec2 a, vec2 b) {
    float d = dot(b, b);
    return vec2(
        dot(a, b),
        a.y * b.x - a.x * b.y
    ) / d;
}

vec2 C_sqrt(vec2 z) {
    float r = length(z);
    float a = atan(z.y, z.x);
    return sqrt(r) * vec2(cos(0.5 * a), sin(0.5 * a));
}

float C_abs2(vec2 z) {
    return dot(z, z);
}


// =========================================================
// SECTION 2. CONFORMAL MAPS ON THE CURRENT BOUNDARY MODEL
//
// Current boundary model:
//   S^2 stereographically represented as C ∪ {∞}
//
// Current conformal maps:
//   complex Möbius maps
//
// Future H^4/S^3 boundary model:
//   S^3 stereographically represented as R^3 ∪ {∞}
//
// Future conformal maps:
//   O(4,1) boundary actions, or compositions of inversions,
//   rotations, translations, and dilations.
// =========================================================

struct Mobius2 {
    vec2 a;
    vec2 b;
    vec2 c;
    vec2 d;
};

struct BoundaryState2 {
    vec2  p;
    float scale;
};

vec2 Map2_apply(Mobius2 M, vec2 z) {
    return C_div(C_mul(M.a, z) + M.b, C_mul(M.c, z) + M.d);
}

vec2 Map2_applyTracked(Mobius2 M, vec2 z, inout float conformalScale) {
    vec2 denom = C_mul(M.c, z) + M.d;
    vec2 det   = C_mul(M.a, M.d) - C_mul(M.b, M.c);

    // |M'(z)| = |ad-bc| / |cz+d|^2
    conformalScale *= length(det) / max(dot(denom, denom), 1e-20);

    return C_div(C_mul(M.a, z) + M.b, denom);
}

void Map2_fixedPoints(Mobius2 M, out vec2 fpPlus, out vec2 fpMinus) {
    // Solve:
    //     z = (az+b)/(cz+d)
    // hence:
    //     c z^2 + (d-a) z - b = 0
    vec2 A = M.c;
    vec2 B = M.d - M.a;
    vec2 C = -M.b;

    if (dot(A, A) < 1e-14) {
        fpPlus  = vec2(0.0);
        fpMinus = vec2(0.0);
        return;
    }

    vec2 disc     = C_mul(B, B) - 4.0 * C_mul(A, C);
    vec2 sqrtDisc = C_sqrt(disc);

    fpPlus  = C_div(-B + sqrtDisc, 2.0 * A);
    fpMinus = C_div(-B - sqrtDisc, 2.0 * A);
}


// =========================================================
// SECTION 3. TWO-GENERATOR GROUP CONSTRUCTION
//
// This is the current PSL(2,C) / Grandma Recipe layer.
// It is not part of the future generic reducer. It is one way
// to produce generators for the present 2D boundary renderer.
// =========================================================

struct KleinianGroup2 {
    Mobius2 A;
    Mobius2 B;

    vec2 fAPlus;
    vec2 fAMinus;
    vec2 fBPlus;
    vec2 fBMinus;
};

void Group2_fromGrandmaRecipe(vec2 ta, vec2 tb, out KleinianGroup2 G) {
    vec2 safeTA = ta;
    vec2 safeTB = tb;

    // Small numerical perturbations prevent exact parabolic /
    // branch-singular cases from producing NaNs.
    if (abs(safeTA.y) < 0.001 && abs(abs(safeTA.x) - 2.0) < 0.001) {
        safeTA.y += 0.0005;
    }

    if (abs(safeTB.y) < 0.001) {
        safeTB.y += 0.0001;
    }

    vec2 tmp   = C_mul(C_mul(safeTB, safeTA), vec2(0.5, 0.0));
    vec2 inner = -(C_mul(tmp, tmp) - C_mul(safeTA, safeTA) - C_mul(safeTB, safeTB));
    vec2 tab   = tmp - C_mul(vec2(0.0, 1.0), C_sqrt(inner));

    vec2 z0Num = C_mul(tab - vec2(2.0, 0.0), safeTB);
    vec2 z0Den = C_mul(safeTB, tab)
               - C_mul(vec2(2.0, 0.0), safeTA)
               + C_mul(vec2(0.0, 2.0), tab);

    vec2 z0 = C_div(z0Num, z0Den);

    G.A.a = C_mul(safeTA, vec2(0.5, 0.0));

    vec2 AbNum = C_mul(safeTA, tab)
               - C_mul(safeTB, vec2(2.0, 0.0))
               + vec2(0.0, 4.0);

    vec2 AbDen = C_mul(C_mul(tab, vec2(2.0, 0.0)) + vec2(4.0, 0.0), z0);

    G.A.b = C_div(AbNum, AbDen);

    vec2 AcNum = C_mul(
        C_mul(safeTA, tab)
        - C_mul(safeTB, vec2(2.0, 0.0))
        - vec2(0.0, 4.0),
        z0
    );

    vec2 AcDen = C_mul(tab, vec2(2.0, 0.0)) - vec2(4.0, 0.0);

    G.A.c = C_div(AcNum, AcDen);
    G.A.d = C_mul(safeTA, vec2(0.5, 0.0));

    G.B.a = C_mul(safeTB - vec2(0.0, 2.0), vec2(0.5, 0.0));
    G.B.b = C_mul(safeTB, vec2(0.5, 0.0));
    G.B.c = C_mul(safeTB, vec2(0.5, 0.0));
    G.B.d = C_mul(safeTB + vec2(0.0, 2.0), vec2(0.5, 0.0));

    Map2_fixedPoints(G.A, G.fAPlus, G.fAMinus);
    Map2_fixedPoints(G.B, G.fBPlus, G.fBMinus);
}


// =========================================================
// SECTION 4. LOXODROMIC / MOD-λ REDUCER FOR ONE GENERATOR
//
// This is still 2D-specific, because it uses:
//   w = (z-alphaPlus)/(z-alphaMinus) in C
//   u = (log |w|, arg w)
//
// Conceptual future H^4/S^3 replacement:
//   After sending fixed points to 0 and ∞ in R^3,
//   a loxodromic conformal map acts as
//       x ↦ ρ R x,  R ∈ SO(3).
//   In log-polar coordinates:
//       x = exp(s) omega,  omega ∈ S^2,
//   this becomes:
//       (s, omega) ↦ (s + log ρ, R omega).
// =========================================================

struct LoxReducer2 {
    vec2  alphaPlus;
    vec2  alphaMinus;

    vec2  lambdaLogStep;

    vec2  uP1;
    vec2  uM1;
    vec2  uMid;

    vec2  cutDir;
    float crossVal;
    vec2  projVec;

    float crossZeroFlag;
    float spiralRate;
};

LoxReducer2 Lox2_fromMap(Mobius2 A, float tileSize) {
    LoxReducer2 R;

    float eps = 1e-5;

    vec2 qA = A.c;
    vec2 qB = A.d - A.a;
    vec2 qC = -A.b;

    vec2 disc     = C_mul(qB, qB) - 4.0 * C_mul(qA, qC);
    vec2 sqrtDisc = C_sqrt(disc);

    vec2 tr     = A.a + A.d;
    vec2 muPlus = 0.5 * (tr + sqrtDisc);

    R.alphaPlus  = C_div(-qB + sqrtDisc, 2.0 * qA);
    R.alphaMinus = C_div(-qB - sqrtDisc, 2.0 * qA);

    // Multiplier in fixed-point coordinate.
    vec2 lambda = C_mul(muPlus, muPlus);

    float rho    = length(lambda);
    float logRho = log(max(rho, eps));
    float theta  = atan(lambda.y, lambda.x);

    vec2 baseStep = vec2(logRho, theta);
    R.lambdaLogStep = baseStep * tileSize;

    vec2 wP1 = C_div(vec2( 1.0, 0.0) - R.alphaPlus,
                     vec2( 1.0, 0.0) - R.alphaMinus);

    vec2 wM1 = C_div(vec2(-1.0, 0.0) - R.alphaPlus,
                     vec2(-1.0, 0.0) - R.alphaMinus);

    R.uP1 = vec2(log(length(wP1) + eps), atan(wP1.y, wP1.x));
    R.uM1 = vec2(log(length(wM1) + eps), atan(wM1.y, wM1.x));

    float angleStep = R.uM1.y - R.uP1.y;
    angleStep -= 2.0 * PI * floor(angleStep / (2.0 * PI) + 0.5);

    R.uMid = vec2(
        0.5 * (R.uP1.x + R.uM1.x),
        R.uP1.y + 0.5 * angleStep
    );

    // Keeps the fundamental tile contents centered as tileSize varies.
    R.uMid += 0.5 * baseStep * (1.0 - tileSize);

    R.spiralRate = abs(logRho) > eps ? theta / logRho : 0.0;

    R.cutDir = R.uM1 - R.uP1;
    R.cutDir.y -= 2.0 * PI * floor(R.cutDir.y / (2.0 * PI) + 0.5);

    R.crossVal = R.lambdaLogStep.x * R.cutDir.y
               - R.lambdaLogStep.y * R.cutDir.x;

    R.crossZeroFlag = abs(R.crossVal) < eps ? 1.0 : 0.0;

    if (R.crossZeroFlag < 0.5) {
        R.projVec = vec2(R.cutDir.y, -R.cutDir.x) / R.crossVal;
    } else {
        R.projVec = vec2(0.0);
    }

    return R;
}

vec2 Lox2_reducePoint(vec2 z, LoxReducer2 R) {
    float eps = 1e-5;

    vec2 w = C_div(z - R.alphaPlus, z - R.alphaMinus);

    vec2 u = vec2(
        0.5 * log(max(dot(w, w), eps * eps)),
        atan(w.y, w.x)
    );

    vec2 diff = u - R.uMid;

    // Unwrap angular coordinate along the loxodromic spiral direction.
    float tilted = diff.y - R.spiralRate * diff.x;
    tilted -= 2.0 * PI * floor(tilted / (2.0 * PI) + 0.5);
    diff.y = tilted + R.spiralRate * diff.x;

    float n;

    if (R.crossZeroFlag > 0.5) {
        n = abs(R.lambdaLogStep.x) > abs(R.lambdaLogStep.y)
          ? floor(diff.x / R.lambdaLogStep.x)
          : floor(diff.y / R.lambdaLogStep.y);
    } else {
        n = floor(dot(diff, R.projVec));
    }

    n = clamp(n, -256.0, 256.0);

    vec2 uReduced = u - n * R.lambdaLogStep;
    vec2 wPrime = exp(uReduced.x) * vec2(cos(uReduced.y), sin(uReduced.y));

    vec2 num = C_mul(wPrime, R.alphaMinus) - R.alphaPlus;
    vec2 den = wPrime - vec2(1.0, 0.0);

    if (dot(den, den) < eps * eps) {
        return z;
    }

    return C_div(num, den);
}


// =========================================================
// SECTION 5. DISTANCE-ESTIMATION DATA
//
// This is the part to make increasingly abstract.
// Current landmarks are points in C.
// Future S^3/R^3 landmarks may be points, circles, spheres,
// or dynamically generated pieces of a domain boundary.
// =========================================================

struct DELandmarks2 {
    vec2 fAPlus;
    vec2 fAMinus;
    vec2 fBPlus;
    vec2 fBMinus;
};

struct DEResult2 {
    float de;
    vec2  reducedPoint;
    float conformalScale;
    int   steps;
};

void DE2_updatePointLandmarks(
    inout float de,
    vec2 z,
    float scale,
    DELandmarks2 L
) {
    de = min(de, scale * distance(z, L.fAPlus));
    de = min(de, scale * distance(z, L.fAMinus));
    de = min(de, scale * distance(z, L.fBPlus));
    de = min(de, scale * distance(z, L.fBMinus));

    // Distinguished points in this normalization.
    de = min(de, scale * distance(z, vec2( 1.0, 0.0)));
    de = min(de, scale * distance(z, vec2(-1.0, 0.0)));
}


// =========================================================
// SECTION 6. REDUCTION POLICY FOR THE CURRENT GRANDMA GROUP
//
// This is the real "fractal renderer" abstraction.
//
// A future S^3 version should preserve this skeleton:
//
//   for each point x:
//       initialize DE and scale
//       repeat:
//           sample landmark distances at current x
//           apply a fast loxodromic/cyclic reducer
//           correct conformal scale
//           apply finite side-pairing/domain reductions
//           correct conformal scale
//           bailout on stagnation
//
// but replace the point type, conformal maps, landmarks, and
// side-pairing tests.
// =========================================================

struct ReducerContext2 {
    KleinianGroup2 G;
    LoxReducer2    AReducer;
    DELandmarks2   landmarks;

    vec2 traceA;
    vec2 traceB;
};

ReducerContext2 Reducer2_makeContext(vec2 traceA, vec2 traceB, float tileSize) {
    ReducerContext2 C;

    C.traceA = traceA;
    C.traceB = traceB;

    Group2_fromGrandmaRecipe(traceA, traceB, C.G);

    C.AReducer = Lox2_fromMap(C.G.A, max(tileSize, 1e-4));

    C.landmarks.fAPlus  = C.G.fAPlus;
    C.landmarks.fAMinus = C.G.fAMinus;
    C.landmarks.fBPlus  = C.G.fBPlus;
    C.landmarks.fBMinus = C.G.fBMinus;

    return C;
}

void Reducer2_reduceByA(
    inout vec2 z,
    inout float scale,
    ReducerContext2 C
) {
    float dAPlusBefore  = distance(z, C.landmarks.fAPlus);
    float dAMinusBefore = distance(z, C.landmarks.fAMinus);

    z = Lox2_reducePoint(z, C.AReducer);

    // Heuristic conformal scale correction for the mod-λ jump.
    // This mirrors the original shader. It is not a rigorous derivative
    // of the discontinuous reduction map.
    float smNum = length(z - C.landmarks.fAPlus)
                * length(z - C.landmarks.fAMinus)
                + 1e-10;

    float smDen = dAPlusBefore
                * dAMinusBefore
                + 1e-10;

    scale /= clamp(smNum / smDen, 0.001, 40.0);
}

void Reducer2_reduceByBIfNeeded(
    inout vec2 z,
    inout float scale,
    ReducerContext2 C
) {
    Mobius2 B = C.G.B;

    vec2 fpPlus  = C.landmarks.fBPlus;
    vec2 fpMinus = C.landmarks.fBMinus;

    vec2 midpointB = 0.5 * (fpPlus + fpMinus);
    float fpDist = length(fpPlus - fpMinus);

    vec2 axisBHat = fpDist > 1e-6
                  ? (fpPlus - fpMinus) / fpDist
                  : vec2(1.0, 0.0);

    float alignFlip = 1.0;

    if (dot(B.c, B.c) > 1e-10) {
        vec2 centerB = C_div(-B.d, B.c);
        float testScore = dot(centerB - midpointB, axisBHat);

        if (testScore > 0.0) {
            alignFlip = -1.0;
        }
    }

    float expPlus  = abs(fpPlus.x)  + pow(abs(fpPlus.y),  1.5);
    float expMinus = abs(fpMinus.x) + pow(abs(fpMinus.y), 1.5);

    float cutoffPlus  = 0.2 + 1.1 * expPlus;
    float cutoffMinus = 0.2 + 1.1 * expMinus;

    // Isometric-circle-style B / B^{-1} tests.
    vec2 denomB  = C_mul(B.c, z) + B.d;
    vec2 denomBI = (B.a + B.d) - denomB; // equals B.a - B.c*z

    float isoDistB  = length(denomB)  - 2.0;
    float isoDistBI = length(denomBI) - 2.0;

    bool inB  = isoDistB  < 0.0;
    bool inBI = isoDistBI < 0.0;

    if (!(inB || inBI)) {
        return;
    }

    bool pickB = false;

    if (inB && inBI) {
        if (C.traceA.x < 0.0) {
            // Bubble/bisector branch used for difficult negative-trace regions.
            float gridScore  = isoDistB - isoDistBI;
            float knifeScore = dot(z - midpointB, axisBHat) * alignFlip;

            float dPlus  = length(z - fpPlus);
            float dMinus = length(z - fpMinus);

            float cp = clamp(dPlus  / 1.2, 0.0, 1.0);
            float cm = clamp(dMinus / 1.2, 0.0, 1.0);

            float infP = 1.0 - cp * cp;
            float infM = 1.0 - cm * cm;

            float bubbleInf = max(infP, infM);
            float bisectorScore = mix(gridScore, 1.5 * knifeScore, bubbleInf);

            pickB = bisectorScore < 0.0;
        } else {
            // Hard cutoff branch.
            vec2 targetFpB  = C.traceB.x >= 0.0 ? fpMinus : fpPlus;
            vec2 targetFpBI = C.traceB.x >= 0.0 ? fpPlus  : fpMinus;

            float targetCutB  = C.traceB.x >= 0.0 ? cutoffMinus : cutoffPlus;
            float targetCutBI = C.traceB.x >= 0.0 ? cutoffPlus  : cutoffMinus;

            float distFpB  = length(z - targetFpB);
            float distFpBI = length(z - targetFpBI);

            float maskB  = smoothstep(targetCutB,  targetCutB  - 0.9, distFpB);
            float maskBI = smoothstep(targetCutBI, targetCutBI - 0.9, distFpBI);

            float scoreB  = isoDistB  - maskB;
            float scoreBI = isoDistBI - maskBI;

            pickB = scoreB < scoreBI;
        }
    } else {
        pickB = inB;
    }

    vec2 targetDenom;
    vec2 numeratorA;
    vec2 numeratorB;

    if (pickB) {
        targetDenom = denomB;
        numeratorA = B.a;
        numeratorB = B.b;
    } else {
        targetDenom = denomBI;
        numeratorA = B.d;
        numeratorB = -B.b;
    }

    float d2 = dot(targetDenom, targetDenom);

    // Derivative scale correction for B or B^{-1}.
    scale *= clamp(d2, 0.025, 1000.0);

    z = C_div(C_mul(numeratorA, z) + numeratorB, targetDenom);
}

DEResult2 Reducer2_estimate(vec2 z, ReducerContext2 C) {
    DEResult2 R;

    float de = 1e20;
    float scale = 1.0;

    vec2 zPrev1 = z + vec2( 1.0, 0.0);
    vec2 zPrev2 = z + vec2(-1.0, 0.0);

    int stepsTaken = 0;

    for (int i = 0; i < MAX_REDUCTION_STEPS; i++) {
        stepsTaken = i + 1;

        DE2_updatePointLandmarks(de, z, scale, C.landmarks);

        Reducer2_reduceByA(z, scale, C);
        Reducer2_reduceByBIfNeeded(z, scale, C);

        // 2-cycle / stagnation bailout.
        if (dot(z - zPrev2, z - zPrev2) < 1e-6) {
            break;
        }

        zPrev2 = zPrev1;
        zPrev1 = z;
    }

    R.de = de;
    R.reducedPoint = z;
    R.conformalScale = scale;
    R.steps = stepsTaken;

    return R;
}



// =========================================================
// GALLERY SHADING (replaces sections 7–8 of the original)
// A fine ink stroke where the distance estimate is under ~1px, a pale halo of
// the same hue out to a few px, paper elsewhere.
// =========================================================

void main() {
    vec2 fragCoord = gl_FragCoord.xy;
    vec2 screen = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
    vec2 z = screen * u_zoom + u_center;

    ReducerContext2 C = Reducer2_makeContext(u_traceA, u_traceB, u_tileSize);
    DEResult2 R = Reducer2_estimate(z, C);

    float dePx = R.de * iResolution.y / max(u_zoom, 1e-20) / u_pixelRatio;   // in CSS px

    float stroke = 1.0 - smoothstep(u_thicknessPx - 0.6, u_thicknessPx + 0.6, dePx);
    float halo = exp(-dePx / 3.0) * 0.35;
    vec3 col = mix(u_paper, u_halo, halo);
    col = mix(col, u_ink, stroke);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
}
