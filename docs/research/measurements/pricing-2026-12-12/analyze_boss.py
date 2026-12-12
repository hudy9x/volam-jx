import json,collections
rows=[json.loads(l) for l in open('/tmp/jx-measure/boss-samples.jsonl')]
by=collections.defaultdict(list)
for r in rows: by[r['id']].append(r)
for bid,l in by.items():
    l.sort(key=lambda r:r['t'])
    name=l[0]['name']; mx=l[0]['maxHp']
    # split into lives: new life when hp jumps up or after gap
    lives=[];cur=[]
    for r in l:
        if cur and (r['t']-cur[-1]['t']>3000 or r['hp']>cur[-1]['hp']+mx*0.5): lives.append(cur);cur=[]
        cur.append(r)
    if cur: lives.append(cur)
    print(f"\n{bid} {name} maxHp={mx} mẫu={len(l)} số 'đời'={len(lives)}")
    for i,life in enumerate(lives):
        first=next((r for r in life if r['hp']<r['maxHp']),None)
        last=life[-1]
        killed=last['hp']<=0 or last['dead']
        near=[r['nearAlive'] for r in life if r['hp']<r['maxHp']]
        if not first: print(f"  đời {i+1}: chưa bị đánh, người gần max={max(r['near'] for r in life)}"); continue
        dur=(last['t']-first['t'])/1000
        dmg=mx-min(r['hp'] for r in life)
        print(f"  đời {i+1}: {'HẠ ĐƯỢC' if killed else 'chưa chết'} | bị đánh {dur:.0f}s | HP còn {min(r['hp'] for r in life)}/{mx} ({dmg/mx*100:.0f}% bị trừ) | người sống gần TB {sum(near)/len(near):.1f} max {max(near)}")
