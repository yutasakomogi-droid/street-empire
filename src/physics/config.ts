// World units are pixels. Speeds are pixels per second and forces are pixels per second squared.
export const carConfig = {
  acceleration: 248, braking: 460, reverseAcceleration: 105,
  topSpeed: 805, reverseLimit: 160, rollingDrag: 13, airDrag: 0.00029,
  grip: 7.4, driftGrip: 1.65, steerRate: 2.48, steerResponse: 6.7,
  collisionRadius: 16, pixelsPerMetre: 14, fixedStep: 1 / 120
} as const;
