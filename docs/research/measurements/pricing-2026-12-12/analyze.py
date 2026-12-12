import json,collections
rows=[json.loads(l) for l in open('/tmp/jx-measure/samples.jsonl')]
by=collections.defaultdict(list)
for r in rows: by[r['u']].append(r)
bands=[(60,89),(120,149),(150,179),(180,200)]
agg=collections.defaultdict(lambda:[0,0,0.0])
for u,l in by.items():
    l.sort(key=lambda r:r['t'])
    lv=l[0]['lv']; b=[x for x in bands if x[0]<=lv<=x[1]]
    if not b: continue
    for a,c in zip(l,l[1:]):
        dt=c['t']-a['t']
        if a['act']=='grind' and c['act']=='grind' and a['map']==c['map'] and dt<60:
            dm=c['money']-a['money']; de=c['exp']-a['exp']
            A=agg[b[0]]; A[0]+=dm; A[1]+=de; A[2]+=dt
print('samples',len(rows),'bots',len(by))
for b,(m,e,t) in sorted(agg.items()):
    if t: print(b,'grind giây',int(t),'| tiền/giờ',int(m/t*3600),'| exp/giờ',int(e/t*3600))
acts=collections.Counter(r['act'] for r in rows); print(acts)
