import { schema, t, type SchemaType } from '@colyseus/schema';

/**
 * Everything a client needs to draw one actor (player or monster).
 * Gameplay-only data (paths, cooldowns, AI) lives in the server-side Sim objects, not here.
 */
export const Actor = schema({
  kind: t.string(),          // 'player' | 'monster'
  name: t.string(),
  sprite: t.string(),        // monsters: original npc res (e.g. ani052); '' for players
  faction: t.string(),       // faction id, '' for monsters
  series: t.string(),        // ngũ hành: 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho'
  gender: t.string(),        // 'male' | 'female' (players: picks the paper-doll set)
  level: t.uint8(),
  x: t.uint16(),
  y: t.uint16(),
  dir: t.uint8(),            // 0..7
  anim: t.string(),          // AnimState
  attackTarget: t.string(),  // last server-started offensive target; queued movement is not engagement
  animSeq: t.uint16(),       // bumps to restart one-shot animations (attack, hurt)
  moveScale: t.float32(),    // running animation rate relative to this actor's base gait (items / horse / slow / AI)
  actionMs: t.float32(),    // duration of the current one-shot, independent of sprite frame count
  jumpMs: t.uint16(),        // Khinh công: flight time of the jump in progress (anim 'jump'), 0 otherwise
  hp: t.uint32(),
  maxHp: t.uint32(),
  mp: t.uint32(),
  maxMp: t.uint32(),
  sp: t.uint8(),             // special resource stacks (e.g. Tiêu Dao [Âm Luật], Vũ Hồn [Nộ])
  spMax: t.uint8(),
  pk: t.uint8(),             // PK mode: 0 Luyện công, 1 Chiến đấu, 2 Đồ sát (shared combat/rules.ts)
  camp: t.string(),          // players: camp shown by the name colour (own, or the team leader's); '' monsters
  battleCamp: t.string(),    // Tống Kim battle camp: '' | 'tong' | 'kim'
  battleRank: t.uint8(),     // Tống Kim rank: 0 (none) | 1..5 (Binh sĩ -> Đại tướng)
  tkTopAura: t.uint8(),      // Tống Kim Top 3 aura: 0 (none) | 1..3 (Top 1..3)
  teamLeader: t.boolean(), // authoritative captain marker visible to nearby players
  team: t.string(),          // players: team id ('' = none; world/teams.ts)
  tongId: t.string(),        // players: bang hội id ('' = none; world/tong.ts)
  tongName: t.string(),      // players: tên bang hội
  tongRole: t.string(),      // players: '' | 'leader' | 'elder' | 'member'
  stallTitle: t.string(),    // players: non-empty while player stall is open (world/stalls.ts)
  scavenging: t.boolean(),   // players: true while AutoPlay scavenge mode is active
  boss: t.uint8(),           // monsters: 0 normal (white), 1 Boss Xanh (blue), 2 Boss Hoàng Kim (gold)
  scale: t.float32(),
  protectedUntil: t.float64(), // server time (ms) until which the actor can't be hit
  horse: t.string(),         // horse in the horse slot, '' = none
  mounted: t.boolean(),
  // paper-doll rows of the equipped helm / armor / weapon / mantle (shared lookOf)
  helm: t.int16(),
  armor: t.int16(),
  weapon: t.int16(),
  mantle: t.int16(),
  // bùa lợi / bùa hại (skill ids) and when each ends (epoch seconds, 0 = while refreshed)
  states: t.array('uint16'),
  stateEnds: t.array('uint32'),
  passiveFx: t.array('uint16'), // visual-only passive effects; never counted as timed states
  ctl: t.uint8(),            // control effects on it: 1 choáng, 2 chậm, 4 độc (world/systems/effects.ts)
  stealth: t.boolean(),      // chế độ Tàng hình kiểm thử (ẩn hoàn toàn với quái/boss/bot/người chơi khác)
  enmityTarget: t.string(),  // Cừu sát (enmity 1v1) opponent session id, '' = none
  enmityAt: t.float64(),     // server epoch ms when Cừu sát becomes active, 0 = none
  followTarget: t.string(),  // session id of player currently being followed, '' = none
  tkTower: t.uint8(),        // 0 = normal, 1 = outer tower, 2 = guard tower, 3 = nexus, 4 = ruined nexus
  tkInvuln: t.boolean(),     // tower invulnerable while preceding tier stands
  tkTarget: t.string(),      // current target actor id locked by this tower
}, 'Actor');
export type Actor = SchemaType<typeof Actor>;

/** Something lying on the ground (monster drop, VT7): an item or money. The piece itself stays on the server. */
export const Ground = schema({
  x: t.int32(),
  y: t.int32(),
  def: t.string(),           // item def id ('armor-0-5'…) or 'money'
  q: t.uint8(),              // quality (0 white, 1 blue…) for the name colour
  amount: t.uint32(),        // money only
  owner: t.string(),         // session id of who may pick it up first ('' = anyone)
  team: t.string(),          // team id of the killer ('' = none; allows teammates to pick up)
  ownerUntil: t.uint32(),    // epoch seconds when anyone may pick it up
}, 'Ground');
export type Ground = SchemaType<typeof Ground>;

export const MapState = schema({
  mapId: t.uint32(),
  playerCount: t.uint16(),
  actors: t.map(Actor).view(),
  ground: t.map(Ground).view(),
}, 'MapState');
export type MapState = SchemaType<typeof MapState>;
