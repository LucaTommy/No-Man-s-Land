// The seven blades of "Low Poly Knife Collection" by BUttERflY_Bee (CC-BY-4.0). They cut the same; pick the one you like.
// The grip sits at the origin, the blade points to -Z and the edge down.
const KNIFE = {
  melee: true, cls: 'Knife', mode: 'semi', rpm: 130, mag: 1, dmg: 60, spread: 0, bloom: 0, flash: 0, move: 1.08, hammer: 0,
  hold: { ref: [0, 0, 0], hip: [-0.04, -0.2, -0.4], ads: [-0.06, -0.14, -0.42], blade: 0.3, two: true },
  rhand: { at: [0, 0, 0], F: [-0.4, -0.8, -0.42], P: [-0.9, 0.42, 0.05], grip: 1 }, lhand: { at: [0, 0, 0], F: [0, 0, -1], P: [1, 0, 0], grip: 0.9 },
  recoil: { back: 0, up: 0, side: 0, cam: 0 }, mech: {}, reload: 'none',
};
const of = (id, name, tip) => ({ ...KNIFE, id: `knife_${id}`, name, tip });
export const KNIVES = [of('combat', 'Combat knife', -0.27), of('bayonet', 'Bayonet', -0.27), of('karambit', 'Karambit', -0.16), of('butterfly', 'Butterfly knife', -0.19), of('nomad', 'Nomad', -0.22), of('skeleton', 'Skeleton knife', -0.21), of('dagger', 'Push dagger', -0.22)];
