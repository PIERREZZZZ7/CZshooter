// pathfinding.js
// Simple grid A* for enemies to navigate around walls

import { walls } from "./walls.js";

const GRID_SIZE = 40; // pixels per cell

export function buildGrid(w, h) {
  const cols = Math.ceil(w / GRID_SIZE);
  const rows = Math.ceil(h / GRID_SIZE);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(0));

  // mark walls as blocked
  for (const wall of walls) {
    const sx = Math.floor(wall.x / GRID_SIZE);
    const sy = Math.floor(wall.y / GRID_SIZE);
    const ex = Math.ceil((wall.x + wall.w) / GRID_SIZE);
    const ey = Math.ceil((wall.y + wall.h) / GRID_SIZE);
    for (let y = sy; y < ey; y++) {
      for (let x = sx; x < ex; x++) {
        if (grid[y] && grid[y][x] !== undefined) grid[y][x] = 1;
      }
    }
  }
  return { grid, cols, rows };
}

export function findPath(gridData, startX, startY, endX, endY) {
  const { grid, cols, rows } = gridData;
  const start = { x: Math.floor(startX / GRID_SIZE), y: Math.floor(startY / GRID_SIZE) };
  const end = { x: Math.floor(endX / GRID_SIZE), y: Math.floor(endY / GRID_SIZE) };

  const inBounds = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
  const key = (x, y) => `${x},${y}`;
  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];

  const open = [start];
  const cameFrom = new Map();
  const g = new Map([[key(start.x,start.y),0]]);

  while (open.length) {
    const current = open.shift();
    if (current.x === end.x && current.y === end.y) {
      // reconstruct path
      const path = [];
      let c = key(end.x,end.y);
      while (cameFrom.has(c)) {
        const [cx,cy] = c.split(",").map(Number);
        path.unshift({x:cx*GRID_SIZE+GRID_SIZE/2,y:cy*GRID_SIZE+GRID_SIZE/2});
        c = cameFrom.get(c);
      }
      return path;
    }
    for (const [dx,dy] of dirs) {
      const nx=current.x+dx, ny=current.y+dy;
      if(!inBounds(nx,ny) || grid[ny][nx]===1) continue;
      const nk=key(nx,ny);
      const ng=g.get(key(current.x,current.y))+1;
      if(!g.has(nk)||ng<g.get(nk)){
        g.set(nk,ng);
        cameFrom.set(nk,key(current.x,current.y));
        open.push({x:nx,y:ny});
      }
    }
  }
  return []; // no path
}
