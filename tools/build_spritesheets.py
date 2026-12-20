#!/usr/bin/env python3
"""Incremental MEGU furniture and food atlas builder (Pillow required)."""
import argparse, hashlib, json, os, tempfile
from pathlib import Path
from PIL import Image

SIZE=2048
PAD=4
MAX_THUMBNAIL=120

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,data):
    b=(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode('utf-8')
    if not p.exists() or p.read_bytes()!=b:
        atomic(p,lambda t:t.write_bytes(b)); print('Updated',p)
def atomic(p,fn):
    fd,n=tempfile.mkstemp(dir=p.parent); os.close(fd); t=Path(n)
    try: fn(t); os.replace(t,p)
    finally: t.unlink(missing_ok=True)
def intersect(a,b):
    x,y,w,h=a; X,Y,W,H=b
    return x<X+W and X<x+w and y<Y+H and Y<y+h
def contains(a,b):
    x,y,w,h=a; X,Y,W,H=b
    return x<=X and y<=Y and x+w>=X+W and y+h>=Y+H
def subtract(free,b):
    result=[]
    X,Y,W,H=b
    for a in free:
        if not intersect(a,b): result.append(a); continue
        x,y,w,h=a
        if X>x: result.append((x,y,X-x,h))
        if X+W<x+w: result.append((X+W,y,x+w-X-W,h))
        if Y>y: result.append((x,y,w,Y-y))
        if Y+H<y+h: result.append((x,Y+H,w,y+h-Y-H))
    result=list(dict.fromkeys(result))
    return [a for a in result if not any(a!=b and contains(b,a) for b in result)]
def thumbnail(root,row,id,kind):
    stem=('KG' if kind=='furniture' else 'FOOD_')+id; p=root/(stem+'@2x.png')
    if kind=='food' and not p.exists():
        candidates=[root/(stem+suffix) for suffix in ('-2x.png','.png')]
        p=next((q for q in candidates if q.exists()),p)
    with Image.open(p) as src: im=src.convert('RGBA')
    if kind=='furniture' and 'animation' in row and row['animation'] is not None:
        data=read(root/(stem+'@2x.json')); frames=data.get('frames',data)
        if isinstance(frames,list): f=frames[0]
        else: f=next(iter(frames.values()))
        r=f['frame']; x,y,w,h=(int(r[k]) for k in ('x','y','w','h'))
        if min(x,y)<0 or min(w,h)<=0 or x+w>im.width or y+h>im.height: raise ValueError('invalid animation frame')
        im=im.crop((x,y,x+w,y+h))
        if f.get('rotated'): raise ValueError('rotated source frame unsupported')
        if f.get('trimmed'):
            s=f['sourceSize']; o=f['spriteSourceSize']; full=Image.new('RGBA',(s['w'],s['h'])); full.paste(im,(o['x'],o['y'])); im=full
    if kind=='furniture' and max(im.size)>MAX_THUMBNAIL:
        im.thumbnail((MAX_THUMBNAIL,MAX_THUMBNAIL),Image.Resampling.LANCZOS)
    if max(im.size)+2*PAD>SIZE: raise ValueError('thumbnail exceeds page size with padding')
    digest=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest()
    return im,digest

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1]); modes=ap.add_mutually_exclusive_group(); modes.add_argument('--rebuild',action='store_true'); modes.add_argument('--validate',action='store_true'); modes.add_argument('--update',action='store_true'); ap.add_argument('--category',choices=['both','furniture','food'],default='both'); args=ap.parse_args()
    for kind in ('furniture','food') if args.category=='both' else (args.category,):
        build(args,kind)

def build(args,kind):
    PREFIX='furniture_thumbnails_' if kind=='furniture' else 'spritesheet_food_'
    list_key='furniture_thumbnail_list' if kind=='furniture' else 'food_atlas_list'
    root=args.root/'assets'/kind; desc=root/(kind+'_description.json'); data=read(desc); app=data['application']; rows=app[kind]; out=root/'spritesheets'; state=out/'build_manifest.json'
    old=read(state) if state.exists() else {}; previous=old.get('entries',{}); entries={}; images={}; errors=[]; seen=set()
    for row in rows:
        try:
            id=str(int(str(row['id']).strip())); name='KG'+id if kind=='furniture' else 'FOOD_'+id+'-2x'
            if name in seen: raise ValueError('duplicate ID '+id)
            seen.add(name); im,digest=thumbnail(root,row,id,kind); images[name]=im; entries[name]={'hash':digest,'w':im.width,'h':im.height}
        except Exception as e: errors.append(f"ID {row.get('id')}: {e}")
    if errors: raise SystemExit('\n'.join(errors)+'\nNo output changed for this category.')
    if not entries: raise SystemExit(f'No {kind} entries; refusing to build empty atlas.')
    free={}; occupied={}
    def page(p):
        if p not in free: free[p]=[(0,0,SIZE,SIZE)]; occupied[p]=[]
    def reserve(p,r):
        page(p)
        if not contains((0,0,SIZE,SIZE),r) or any(intersect(r,b) for b in occupied[p]): raise ValueError('invalid manifest placement; use --rebuild')
        occupied[p].append(r); free[p]=subtract(free[p],r)
    if not args.rebuild:
        for name,e in entries.items():
            o=previous.get(name)
            if o and e['w']<=o['w'] and e['h']<=o['h']:
                p,x,y=o['page'],o['x'],o['y']; reserve(p,(x-PAD,y-PAD,e['w']+2*PAD,e['h']+2*PAD)); e.update(page=p,x=x,y=y)
    for name,e in sorted(entries.items(),key=lambda kv:(-max(kv[1]['w'],kv[1]['h']),-kv[1]['w']*kv[1]['h'],kv[0])):
        if 'page' in e: continue
        w,h=e['w']+2*PAD,e['h']+2*PAD
        options=[(min(W-w,H-h),max(W-w,H-h),p,y,x) for p,rects in free.items() for x,y,W,H in rects if W>=w and H>=h]
        if options: _,_,p,y,x=min(options)
        else: p=next(i for i in range(len(free)+1) if i not in free); x=y=0
        reserve(p,(x,y,w,h)); e.update(page=p,x=x+PAD,y=y+PAD)
    pages=sorted(free); names=[PREFIX+str(p) for p in pages]
    if args.validate:
        if entries!=previous or app.get(list_key)!=names: raise SystemExit('Atlas out of date; run --update.')
        for p in pages:
            name=PREFIX+str(p); expected={k:frame(e) for k,e in entries.items() if e['page']==p}
            if read(out/(name+'.json')).get('frames')!=expected: raise SystemExit('Metadata mismatch: '+name)
            with Image.open(out/(name+'.png')) as im:
                if im.size!=(SIZE,SIZE): raise SystemExit('Invalid sheet dimensions: '+name)
                for k,e in entries.items():
                    if e['page']==p and im.crop((e['x'],e['y'],e['x']+e['w'],e['y']+e['h'])).convert('RGBA').tobytes()!=images[k].tobytes(): raise SystemExit('Pixel mismatch: '+k)
        print('Validation passed'); return
    out.mkdir(parents=True,exist_ok=True)
    for p in pages:
        name=PREFIX+str(p); subset={k:e for k,e in entries.items() if e['page']==p}; prior={k:e for k,e in previous.items() if e['page']==p}; png=out/(name+'.png'); js=out/(name+'.json')
        if args.rebuild or subset!=prior or not png.exists() or not js.exists():
            sheet=Image.new('RGBA',(SIZE,SIZE))
            for k,e in subset.items():
                im=images[k]; x,y,w,h=(e[a] for a in ('x','y','w','h')); sheet.paste(im,(x,y))
                # Extrude two pixels on all sides, including corners.
                for a in (-2,-1,w,w+1):
                    edge=im.crop((0 if a<0 else w-1,0,1 if a<0 else w,h)); sheet.paste(edge,(x+a,y))
                for b in (-2,-1,h,h+1):
                    yy=y if b<0 else y+h-1; sheet.paste(sheet.crop((x-2,yy,x+w+2,yy+1)),(x-2,y+b))
            atomic(png,lambda t:sheet.save(t,format='PNG')); print('Updated',png)
            write(js,{'frames':{k:frame(e) for k,e in subset.items()},'meta':{'image':png.name,'size':{'w':SIZE,'h':SIZE},'scale':'1'}})
    app[list_key]=names; write(desc,data); write(state,{'version':1,'entries':entries})
    print(f'{len(entries)} {kind} sprites in {len(pages)} pages. Obsolete pages, if any, are retained but no longer referenced.')
def frame(e):
    w,h=e['w'],e['h']; return {'frame':{k:e[k] for k in ('x','y','w','h')},'rotated':False,'trimmed':False,'spriteSourceSize':{'x':0,'y':0,'w':w,'h':h},'sourceSize':{'w':w,'h':h}}
if __name__=='__main__': main()
