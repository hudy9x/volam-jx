import assert from 'node:assert/strict';
import test from 'node:test';
import { C2S, S2C, MAX_TEAM, normalizeBotScenario, type TeamMsg } from '../packages/shared/src/index.js';
import { TeamInviter, BOT_TEAM_INVITE, type TeamCandidate } from '../tools/bots/runner/TeamInviter.js';
import { BotClient, type RunStats } from '../tools/bots/runner/BotClient.js';
const actor = (id:string, changes:Partial<TeamCandidate> = {}):TeamCandidate => ({id,kind:'player',name:id,hp:100,team:'',x:0,y:0,...changes});
const self=actor('leader');
const team=(leader='leader', count=2):TeamMsg=>({id:'t',leader,members:Array.from({length:count},(_,i)=>({name:i?'member'+i:'leader',online:true,level:1,faction:'',camp:'',mapId:37,hp:100,maxHp:100}))});
test('team invite/accept modes are independent, default both on, and bot auto defaults to follow leader 300px',()=>{
  const def = normalizeBotScenario({});
  assert.deepEqual([def.activities.autoInviteTeam,def.activities.autoAcceptTeam],[true,true]);
  assert.equal(def.auto.autoFollowLeader, true);
  assert.equal(def.auto.autoFollowLeaderRadius, 300);
  for(const [invite,accept,expected] of [[true,true,[true,true]],[true,false,[true,false]],[false,true,[false,true]],[false,false,[false,false]]] as const){
    const a=normalizeBotScenario({activities:{autoInviteTeam:invite,autoAcceptTeam:accept}}).activities;
    assert.deepEqual([a.autoInviteTeam,a.autoAcceptTeam],expected);
  }
});
test('invite picks nearest living unteamed player, excludes self/NPC/monster/teamed/dead and waits for team snapshot',()=>{
  const invite=new TeamInviter();const actors=[self,actor('dead',{hp:0}),actor('monster',{kind:'monster'}),actor('npc',{kind:'npc'}),actor('teamed',{team:'t'}),actor('far',{x:1000}),actor('near',{x:100})];
  assert.equal(invite.next(0,self,actors,undefined),null);
  assert.equal(invite.next(0,self,actors,null),'near');
  assert.equal(invite.next(1,self,actors,null),null);
  assert.equal(invite.next(BOT_TEAM_INVITE.gapMs,self,actors,null),'far');
  assert.equal(invite.next(10000,self,actors,null),null);
  assert.equal(invite.next(BOT_TEAM_INVITE.targetGapMs,self,actors,null),'near');
});
test('non-leader/full/dead cannot invite, pending invitations reserve available slots',()=>{
  for(const [a,t] of [[{...self,hp:0},null],[{...self,team:'t'},team('other')],[{...self,team:'t'},team('leader',MAX_TEAM)],[{...self,team:'t'},null]] as const)
    assert.equal(new TeamInviter().next(0,a,[actor('target')],t),null);
  const invite=new TeamInviter();const actors=Array.from({length:MAX_TEAM+1},(_,i)=>actor('target'+i,{x:i}));
  for(let i=0;i<MAX_TEAM-1;i++)assert.ok(invite.next(i*5000,self,actors,null));
  assert.equal(invite.next(40000,self,actors,null),null);
  assert.ok(new TeamInviter().next(0,{...self,team:'t'},actors,team()));
  const delayed = new TeamInviter(3000);
  assert.equal(delayed.next(10_000, self, actors, null), null);
  assert.equal(delayed.next(12_999, self, actors, null), null);
  assert.equal(delayed.next(13_000, self, actors, null), 'target0');
  assert.equal(delayed.next(13_000 + BOT_TEAM_INVITE.gapMs - 1, self, actors, null), null);
  assert.equal(delayed.next(13_000 + BOT_TEAM_INVITE.gapMs, self, actors, null), 'target1');
});
test('BotClient connects modes to real protocol handlers and team invitations work with chat/sell off',async()=>{
  const originalFetch=globalThis.fetch;
  globalThis.fetch=(async (url: string | URL | Request, init?: RequestInit)=>{
    if(String(url).endsWith('/api/maps')) return new Response(JSON.stringify({version:1,maps:{}}));
    assert.ok(String(url).endsWith('/api/enter-map'));
    assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer test');
    assert.deepEqual(JSON.parse(String(init?.body)),{charId:'test'});
    return new Response(JSON.stringify({mapId:37}));
  }) as typeof fetch;
  try { for(const mode of ['both','invite','accept','off','no-grind'] as const){
    const sc=normalizeBotScenario({activities:{grind:mode!=='no-grind',chat:false,sell:false,autoInviteTeam:mode==='both'||mode==='invite'||mode==='no-grind',autoAcceptTeam:mode==='both'||mode==='accept'}});
    const run:RunStats={orders:0,dropped:0,deaths:0,rejoins:0,transfers:0,errors:0,lastError:''};
    const bot=new BotClient({username:'test',token:'test',charId:'test',mapId:37},sc,()=>0,run);
    const handlers=new Map<string,(msg:any)=>void>();const sent:{type:string;msg:any}[]=[];
    const selfActor = actor('leader');
    const room={sessionId:'leader',state:{actors:new Map([['leader',selfActor],['near',actor('near')]])},onMessage:(t:string,f:(m:any)=>void)=>handlers.set(t,f),onLeave:()=>{},onError:()=>{},leave:async()=>{},send:()=>{}};
    (bot as any).client={joinOrCreate:async()=>room};bot.behavior={kind:'grind',onMap:()=>{},update:()=>{}};
    bot.send=(type,msg)=>{sent.push({type,msg});};await bot.connect();
    handlers.get(S2C.team)!(null);handlers.get(S2C.teamInvite)!({from:'other'});bot.updateSocial(0);
    if(mode==='both')assert.deepEqual(sent,[{type:C2S.team,msg:{op:'accept',name:'other'}},{type:C2S.team,msg:{op:'invite',name:'near'}}]);
    else if(mode==='invite')assert.deepEqual(sent,[{type:C2S.team,msg:{op:'invite',name:'near'}}]);
    else if(mode==='accept')assert.deepEqual(sent,[{type:C2S.team,msg:{op:'accept',name:'other'}}]);
    else assert.equal(sent.length,0);
    if (mode === 'both') {
      (selfActor as any).stallTitle = 'Sạp';
      handlers.get(S2C.teamInvite)!({from:'other2'});
      bot.updateSocial(10000);
      assert.equal(sent.length, 2, 'stalling bot must neither accept nor invite');
      delete (selfActor as any).stallTitle;
    }
    bot.stopped=true;handlers.get(S2C.teamInvite)!({from:'other'});bot.updateSocial(60000);
    assert.equal(sent.length,mode==='both'?2:mode==='invite'||mode==='accept'?1:0);
  } } finally { globalThis.fetch=originalFetch; }
});
