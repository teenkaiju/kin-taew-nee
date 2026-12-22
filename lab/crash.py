"""lab เท่านั้น: พิมพ์สาเหตุและสแตกของรายงานแอปปิดเอง"""
import glob,json,os
seen=set()
for f in sorted(glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/KinTaewNee*.ips"))):
    try:
        t=open(f).read(); d=json.loads(t[t.index("\n")+1:])
        im=d["usedImages"]; th=d["threads"][d.get("faultingThread",0)]["frames"][:45]
        key=tuple(x.get("symbol","") for x in th[:8])
        if key in seen: continue
        seen.add(key)
        print("CRASH",os.path.basename(f),d.get("exception"),d.get("asi"),d.get("termination"))
        for x in th: print("   ",im[x["imageIndex"]].get("name"),x.get("symbol"),x.get("sourceFile"),x.get("sourceLine"))
    except Exception as e: print("CRASH?",f,e)
