import * as THREE from 'three';
import { CONFIG } from '../config.js';

const { tiles, colors } = CONFIG;

/**
 * Builds placeholder 3D objects for a Grid: ground slab, walls (one
 * InstancedMesh), the Christmas tree and Svarliuk's nest.
 * Returns a Group so the whole level can be removed at once.
 */
export function buildLevel(grid) {
  const group = new THREE.Group();
  group.name = 'level';
  const s = grid.cellSize;

  // Ground: a thin snowy slab slightly larger than the board.
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(grid.worldWidth + 0.4 * s, 0.4 * s, grid.worldDepth + 0.4 * s),
    [
      new THREE.MeshStandardMaterial({ color: colors.groundEdge, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: colors.groundEdge, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: colors.ground, roughness: 0.9 }), // top
      new THREE.MeshStandardMaterial({ color: colors.groundEdge, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: colors.groundEdge, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: colors.groundEdge, roughness: 0.9 }),
    ],
  );
  ground.position.y = -0.2 * s;
  ground.receiveShadow = true;
  group.add(ground);

  // Walls: grey cubes, all in a single draw call.
  const walls = grid.findAll(tiles.WALL);
  const wallHeight = 0.8 * s;
  const wallMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.96 * s, wallHeight, 0.96 * s),
    new THREE.MeshStandardMaterial({ color: colors.wall, roughness: 0.8 }),
    walls.length,
  );
  const m = new THREE.Matrix4();
  walls.forEach((c, i) => {
    const p = grid.toWorld(c.x, c.y);
    m.makeTranslation(p.x, wallHeight / 2, p.z);
    wallMesh.setMatrixAt(i, m);
  });
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Christmas tree: green cone on a short trunk.
  for (const c of grid.findAll(tiles.TREE)) {
    const p = grid.toWorld(c.x, c.y);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * s, 0.12 * s, 0.3 * s, 8),
      new THREE.MeshStandardMaterial({ color: colors.treeTrunk }),
    );
    trunk.position.y = 0.15 * s;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.45 * s, 1.5 * s, 12),
      new THREE.MeshStandardMaterial({ color: colors.tree, roughness: 0.7 }),
    );
    cone.position.y = 0.3 * s + 0.75 * s;
    for (const mesh of [trunk, cone]) mesh.castShadow = true;
    tree.add(trunk, cone);
    tree.position.set(p.x, 0, p.z);
    tree.name = 'tree';
    group.add(tree);
  }

  // Nest: dark half-dome.
  for (const c of grid.findAll(tiles.NEST)) {
    const p = grid.toWorld(c.x, c.y);
    const nest = new THREE.Mesh(
      new THREE.SphereGeometry(0.42 * s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: colors.nest, roughness: 1 }),
    );
    nest.position.set(p.x, 0, p.z);
    nest.castShadow = true;
    nest.name = 'nest';
    group.add(nest);
  }

  return group;
}
