// Single source of truth for floating object physics, feel, hover timing, and island-theme hover colours.
// Values derived from docs/reference-physics.md (andreysol.in measurement study, Stage 1 commit 8306081)
// and Stage 2 amendments (island-theme contrast audit, MentorPick non-link privacy rule).

export const FLOAT_CONFIG = {
  // S2 Idle float (ref tech chips mean: xAmp 33.6±3.6px, yAmp 30.2±7.5px, xPer 7.7±1.9s, yPer 5.0±2.0s)
  idle: {
    ampX: 33,
    ampY: 33,
    mobileAmpX: 10,
    mobileAmpY: 12,
    certAmpX: 18,
    certAmpY: 16,
    contactAmpX: 16,
    contactAmpY: 15,
    periodX: 7.7,
    periodY: 5.0,
    rotAmpDeg: 5, // Ref 18.1°; capped well below 12° HARD upright check
    certRotAmpDeg: 4,
    rotPeriodS: 6.2,
  },

  // S5 Home return spring (ref chip-med fit: ωn = 3.5 rad/s, ζ = 1.10, τ ≈ 530 ms)
  // Applied per-frame as k = m*ω^2, c = 2*m*ζ*ω with Rapier linearDamping near 0
  spring: {
    omegaN: 3.5,
    frequencyHz: 0.56,
    zeta: 1.1,
    returnTauMs: 530,
    maxDampStep: 0.85,
    rapierLinearDamping: 0.02,
    rapierAngularDamping: 3.6,
    uprightK: 55,
    uprightC: 14,
  },

  // S3 Speed-gated pointer influence (ref: 150px/s no effect, 600px/s +32%, 2000px/s clear push ~32px)
  pointer: {
    radiusPx: 155, // UNKNOWN default (gives ~3-4 frames contact on fast 2000+ px/s sweeps)
    speedZeroBelowPxS: 180,
    speedMidPxS: 600,
    speedFullPxS: 2000,
    speedMidGain: 0.14,
    pushStrength: 30000,
    wakeGain: 8000,
    wakeDecayRate: 0.78,
    postDragSuppressMs: 350,
    maxPushSpeedPxS: 520,
    maxDispPx: 32,
    velSmoothMs: 28,
    velDecayMs: 110,
  },

  // S4 Hover scale, exponential colour transition & island-theme hover palette
  hover: {
    scaleTarget: 1.16, // Ref planar 1.121–1.200 (mean 1.16)
    scaleInMs: 110, // Ref 50–200ms
    scaleOutMs: 130, // Ref 50–267ms
    colorInMs: 208, // Ref 183–233ms (mean 208ms)
    colorOutMs: 294, // Ref 283–300ms (mean 294ms)
    // Threshold crossing factor for exponential 1 - exp(-t/tau): 92% settled at -ln(0.08) = 2.5257 * tau
    settleFactor: 2.5257,
    tauScaleInMs: 49.0, // Discrete 92%-cross ~108ms (target 110ms)
    tauScaleOutMs: 59.0, // Discrete 92%-cross ~130ms (target 130ms)
    tauColorInMs: 82.3, // 208 / 2.5257
    tauColorOutMs: 116.4, // 294 / 2.5257 (~115ms measured)
    accentColor: '#F2C14E', // Sunlit Gold (island-theme winner, 11.28:1 with #0D1117)
    accentColorBottom: '#E0AA32',
    textColor: '#0D1117',
    pinTop: '#FFF1BF',
    pinBottom: '#B58319',
    restBgTop: '#1B1C25',
    restBgBottom: '#121218',
    restBorder: 'rgba(255,255,255,0.14)',
    restBevel: 'rgba(255,255,255,0.16)',
    restText: '#EDEDED',
    aiAccentTop: '#8567FF',
    aiAccentBottom: '#583AD4',
    contactHoverBrake: 0.85,
  },

  // S1 Entrance & Exit (ref outer chips 633–1334ms, stagger cluster 0–150ms, power2Out RMS 0.019–0.097)
  entrance: {
    durationMs: 900,
    staggerMs: 60,
    easing: 'power2Out',
    originOffsetY: 36,
    originOffsetSideX: 18,
    startScale: 0.86,
  },

  exit: {
    durationMs: 220, // UNKNOWN default
    endScale: 0.9,
  },

  // Throw & click gates (ref inheritance/restitution UNKNOWN -> existing HARD-verified defaults)
  throw: {
    sampleWindowMs: 100,
    gain: 1.4,
    maxSpeedPxS: 1400,
    angularGain: 0.0025,
    maxAngVel: 1.6,
    restitution: 0.68,
    certRestitution: 0.45,
    wallRestitution: 0.65,
    friction: 0.06,
    dragFollowGain: 24,
    clickMaxDistPx: 8,
    clickMaxDurationMs: 350,
    externalClickWindowMs: 400,
  },

  // Play-area padding & chip cluster spacing
  layout: {
    edgePadX: 14,
    stackRowGapDesktop: 34,
    stackColGapDesktop: 26,
    stackRowGapMobile: 16,
    stackColGapMobile: 12,
    certGapDesktop: 34,
    certGapNarrowX: 28,
    certGapMobileX: 20,
    certGapMobileY: 22,
  },
};
