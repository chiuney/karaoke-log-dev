"""Manual isolated HTTP test; run only against the explicitly approved synthetic fixture.
No real-user credentials, no service key, no production calls. Token is read
from a private file and never printed. Caller is responsible for fixture cleanup.
"""
import argparse
import concurrent.futures
import json
import pathlib
import re
import subprocess
import tempfile
import threading
import os

parser=argparse.ArgumentParser()
parser.add_argument("--confirm-isolated-fixture",action="store_true",required=True)
parser.add_argument("--token-file",required=True)
args=parser.parse_args()
origin="https://mpewcakridmkfwefcilm.supabase.co"
fixture_user="d5ba0000-0000-4000-8000-000000000001"
fixture_record="d5ba0000-0000-4000-8000-000000000011"
video="abcdefghijk"
access=(pathlib.Path(__file__).resolve().parent.parent/"practice-access.js").read_text()
key=re.search(r"isolated\?'(sb_publishable_[A-Za-z0-9_-]+)'",access).group(1)
token_path=pathlib.Path(args.token_file)
if token_path.stat().st_mode & 0o077: raise SystemExit("token file permissions are not private")
token=token_path.read_text().strip()
if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",token): raise SystemExit("invalid token format")
result={}
fd,header_path=tempfile.mkstemp(prefix="prc-isolated-headers-")
try:
    with os.fdopen(fd,"w") as h:
        h.write("apikey: "+key+"\nAuthorization: Bearer "+token+"\nContent-Type: application/json\nOrigin: https://chiuney.github.io\n")
    def http(path,body=None,method="POST"):
        cmd=["curl","-sS","--max-time","15","-w","\n%{http_code}","-H","@"+header_path,"-X",method,origin+path]
        if body is not None: cmd+=["--data-binary","@-"]
        r=subprocess.run(cmd,input=json.dumps(body) if body is not None else None,capture_output=True,text=True)
        if r.returncode: raise RuntimeError("HTTP transport failed: "+str(r.returncode))
        raw,status=r.stdout.rsplit("\n",1)
        return int(status),json.loads(raw) if raw.strip() else None
    def rpc(action,rev=None,payload=None,record=fixture_record):
        return http("/rest/v1/rpc/prc_practice_state",{"p_record_id":record,"p_video_id":video,"p_action":action,"p_expected_revision":rev,"p_payload":payload or {}})
    def ok(pair,op):
        status,d=pair
        if status!=200 or not isinstance(d,dict) or d.get("videoId")!=video:
            raise RuntimeError(op+" failed; HTTP "+str(status)+" / "+str((d or {}).get("code")))
        return d
    def check_state(d,revision,sections):
        assert d["revision"]==revision and len(d["sections"])==sections
    def mark(name): result[name]="pass"
    status,user=http("/auth/v1/user",method="GET")
    if status!=200 or not user or user.get("id")!=fixture_user:
        raise SystemExit("refused: token not for approved synthetic account")
    mark("verified_fixture_auth")
    st=ok(rpc("load"),"load")
    check_state(st,0,0);assert st["settingsSaved"] is False
    mark("load")
    st=ok(rpc("create_section",0,{"startMs":1000,"endMs":3000}),"create")
    check_state(st,1,1);sid=st["sections"][0]["id"]
    mark("create")
    settings={"rate":.75,"leadSeconds":2,"lyricId":123}
    st=ok(rpc("save_settings",1,settings),"save")
    check_state(st,2,1);assert st["settings"]==settings and st["settingsSaved"]==True
    mark("save_settings")
    st=ok(rpc("update_section",2,{"id":sid,"startMs":1200,"endMs":2900}),"update")
    check_state(st,3,1);assert st["sections"][0]=={"id":sid,"startMs":1200,"endMs":2900}
    mark("update")
    st=ok(rpc("load"),"readback");check_state(st,3,1);assert st["settings"]==settings
    mark("readback")
    s,d=rpc("create_section",2,{"startMs":3000,"endMs":4000})
    assert s!=200 and d["code"]=="40001"
    mark("stale_revision")
    # Actual independent concurrent HTTP requests, same synthetic account/session.
    barrier=threading.Barrier(2)
    def contender(i):
        barrier.wait(timeout=5)
        return rpc("create_section",3,{"startMs":4000+i*1000,"endMs":4500+i*1000})
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        pairs=list(pool.map(contender,[0,1]))
    successes=[(s,d) for s,d in pairs if s==200];rejections=[(s,d) for s,d in pairs if s!=200]
    assert len(successes)==len(rejections)==1 and rejections[0][1]["code"]=="40001"
    st=ok(rpc("load"),"concurrent readback");check_state(st,4,2)
    other=next(x["id"] for x in st["sections"] if x["id"]!=sid)
    mark("concurrent_revision")
    st=ok(rpc("delete_section",4,{"id":sid}),"delete1");check_state(st,5,1)
    st=ok(rpc("delete_section",5,{"id":other}),"delete2");check_state(st,6,0)
    st=ok(rpc("load"),"final readback");check_state(st,6,0);assert st["settings"]==settings
    mark("delete_and_readback")
    s,d=rpc("load",record="d5ba0000-0000-4000-8000-000000000099")
    assert s!=200 and d["code"]=="P0002"
    mark("unowned_record_rejected")
    # Real sign-out, then the previously issued JWT must fail database auth.
    s,_=http("/auth/v1/logout?scope=local")
    assert s in (200,204)
    mark("logout")
    s,d=rpc("load")
    assert s in (401,403) and d["code"]=="42501"
    mark("logged_out_token_rejected")
    print(json.dumps({"project":"karaoke-log-test","checks":result,"passed":len(result),"failed":0},ensure_ascii=False))
finally:
    os.unlink(header_path)
