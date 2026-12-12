import json,urllib.request,sys,time,collections
def get():
    return json.load(urllib.request.urlopen('http://localhost:2567/api/dev/bots/report',timeout=5))
d=get(); on=[b for b in d['bots'] if b['online']]
print('online',len(on),'of',len(d['bots']))
c=collections.Counter(b['activityKind'] for b in on); print(c)
lv=collections.Counter((b['level']//10*10) for b in on); print(sorted(lv.items()))
for b in sorted(on,key=lambda b:-b['level'])[:8]: print(b['name'],b['level'],b['money'],b['mapName'],b['activityKind'])
