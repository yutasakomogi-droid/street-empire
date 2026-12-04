import {Circuit, type Point} from './circuit';
export const roadWidth = 326;
export const start = { x: 610, y: 1670 };
export const world = { width: 2790, height: 2760 };

const nodes: Point[] = [];
function point(x: number, y: number) { nodes.push({ x, y }); }
function line(x: number, y: number) {
  const a = nodes[nodes.length - 1];
  const n = Math.ceil(Math.hypot(x - a.x, y - a.y) / 22);
  for (let i = 1; i <= n; i++) point(a.x + (x-a.x)*i/n, a.y + (y-a.y)*i/n);
}
function curve(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
  const a = nodes[nodes.length - 1];
  for (let i = 1; i <= 36; i++) {
    const t = i/36, s = 1-t;
    point(s*s*s*a.x + 3*s*s*t*ax + 3*s*t*t*bx + t*t*t*x, s*s*s*a.y + 3*s*s*t*ay + 3*s*t*t*by + t*t*t*y);
  }
}
point(start.x,start.y); line(610,780); curve(610,480,685,412,987,412);
line(1480,412); curve(1710,412,1700,680,1880,770); line(2030,845);
curve(2240,950,2250,1080,2170,1300); line(1950,1960);
curve(1880,2180,1770,2320,1550,2320); line(960,2320);
curve(695,2320,610,2210,610,1955); line(start.x,start.y);
export const route = nodes;
// Tire stacks sit inside the track verge. The same positions drive drawing and collision.
export const obstacles = [
  {x: 473,y:1442,r:14},{x:475,y:1470,r:14},{x:752,y:1815,r:15},
  {x:755,y:1845,r:15},{x:640,y:540,r:17},{x:1425,y:560,r:17},{x:1530,y:2180,r:16}
];

export const docklands = new Circuit({
  id: 'docklands', name: 'Docklands', number: '01', route, roadWidth, obstacles, checkpoints: 12,
  grid: [
    {distance: -119, lane: 61}, {distance: -183, lane: -79},
    {distance: -247, lane: 61}, {distance: -311, lane: -79}
  ]
});