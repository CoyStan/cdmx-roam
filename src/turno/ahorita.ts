// The same three ink shapes on the delivery case and in the app. 32 × 32,
// origin at the top left. The stepped crossbar stays visible at riding scale.
export const ahorita = [
  [[4,25],[18,7],[25,7],[29,25],[22.5,25],[21.7,21],[15.4,21],[18.4,17],[21,17],[20,12],[10.5,25]],
  [[6,10],[13,10],[11,12.6],[4,12.6]],
  [[3,15],[9,15],[7,17.6],[1,17.6]],
] as const;

export const deliveryLogo = `<svg viewBox="0 0 32 32" aria-hidden="true">${ahorita.map(points =>
  `<polygon fill="currentColor" stroke="none" points="${points.join(" ")}"/>`).join("")}</svg>`;
