// People on the trail: only where a task needs them. Each has a model of their own (never
// the traveler's body in other clothes), on the same skeleton, so they stand, breathe and look
// around with the same code; they turn to face the player when they come close.
// What they say, and what the traveler answers, is in talk.js.
import * as THREE from 'three/webgpu';
import { setupCharacter, poseCharacter } from './character.js';
import { createTalk } from './talk.js';
import { footShadow } from './contact.js';

const BODY = 1.15;      // the same scale as the traveler (player.js)
const LOAD_AT = 400;    // metres: a person's model is fetched when the player comes this close
const SHOW_AT = 140;    // and drawn from here on

// models: person -> file; loadModel(file) resolves to the loaded scene
export function createPeople({ scene, loadModel, heightmap, player, canvas, models = {} }) {
  const people = [];
  const add = (id, { position, facing = 0, sit = false }) => {
    if (!models[id] || !position) return null;
    const root = new THREE.Group();
    scene.add(root);
    root.position.set(position[0], heightmap.ground(position[0], position[2], position[1] + 0.3), position[2]);
    const p = { id, root, rig: null, tries: 0, loading: false, heading: facing, home: facing, sit, phase: Math.random() * 6, idle: Math.random() * 5, say: 0, give: 0, nod: 0 };
    people.push(p);
    return p;
  };

  // the model comes while the player walks up; a failed download is tried again, and the talk works without it
  const load = async (p) => {
    p.loading = true; p.tries += 1;
    try {
      const body = await loadModel(models[p.id]);
      const holder = new THREE.Group();
      holder.scale.setScalar(BODY);
      holder.add(body);
      p.root.add(holder);
      holder.updateMatrixWorld(true);
      p.rig = setupCharacter(body, { real: true }); p.shade = footShadow(scene, heightmap, player.blob);
    } catch (err) {
      console.warn(`person ${p.id}: ${err.message}`);
      setTimeout(() => { p.loading = false; }, 5000);
    }
  };

  const update = (dt) => {
    const now = performance.now() / 1000;
    for (const p of people) {
      const away = Math.hypot(player.position.x - p.root.position.x, player.position.z - p.root.position.z);
      if (!p.rig && !p.loading && p.tries < 4 && away < LOAD_AT) load(p);
      // far away: not drawn and not posed
      p.root.visible = away < SHOW_AT;
      if (p.held) {                                        // rides along on something that moves (guided.js puts them there)
        if (!p.root.visible || !p.rig) continue; const y = p.root.position.y; poseCharacter(p.rig, { stride: 0, phase: p.phase, t: now + p.phase, idle: 0, dt, say: p.say, give: p.give, nod: p.nod, ground: () => y }); p.pose?.(dt, now); continue;
      }
      p.shade?.(p.root, p.heading, { sit: p.sit });
      if (!p.root.visible || !p.rig) continue;
      p.idle += dt;
      // look at the traveler when they come within 9 m, back to their own view otherwise
      const dx = player.position.x - p.root.position.x; const dz = player.position.z - p.root.position.z;
      const near = !p.sit && Math.hypot(dx, dz) < 9;      // sitters keep looking at the view
      const want = near ? Math.atan2(-dx, -dz) + Math.PI : p.home;
      const d = Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading));
      p.heading += d * Math.min(1, dt * 2.5);
      p.root.rotation.y = p.heading;
      poseCharacter(p.rig, { stride: 0, phase: p.phase, t: now + p.phase, idle: p.idle, dt, sit: p.sit ? 1 : 0, say: p.say, give: p.give, nod: p.nod, ground: (x, z) => heightmap.ground(x, z, p.root.position.y + 0.3) });
    }
  };

  const get = (id) => people.find((p) => p.id === id);
  // where a person's head is, for "is it in the picture"
  const headOf = (id) => { const p = get(id); return p ? new THREE.Vector3(p.root.position.x, p.root.position.y + (p.sit ? 1.1 : 1.65), p.root.position.z) : null; };
  const talk = createTalk({ scene, player, canvas, heightmap, get });
  // who stands near the traveler and is drawn (their breath in the cold, weather-scene.js)
  const near = (far) => people.filter((p) => p.rig && p.root.visible && p.root.position.distanceTo(player.position) < far);
  return { add, update, get, headOf, near, talk, say: talk.say, next: talk.next, talking: talk.talking };
}
