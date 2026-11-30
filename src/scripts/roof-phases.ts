// Timeline for the roof assembly, as fractions of the scroll section.
// Shared by the scroll controller and the Three.js scene (kept separate so the
// controller can load without pulling in Three.js).
export const PHASES = {
  underlay: [0.03, 0.17],
  battens: [0.15, 0.3],
  slates: [0.3, 0.76],
  ridge: [0.77, 0.87],
  breathe: [0.87, 1],
} as const;
