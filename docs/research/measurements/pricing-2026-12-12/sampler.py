import json,urllib.request,time
out=open('/tmp/jx-measure/samples.jsonl','a')
end=time.time()+600
while time.time()<end:
    try:
        d=json.load(urllib.request.urlopen('http://localhost:2568/api/dev/bots/report',timeout=5))
        t=time.time()
        for b in d['bots']:
            if b['online']: out.write(json.dumps({'t':t,'u':b['username'],'lv':b['level'],'money':b['money'],'exp':b['exp'],'act':b['activityKind'],'map':b['mapName']},ensure_ascii=False)+'\n')
        out.flush()
    except Exception as e: pass
    time.sleep(20)
