#!/usr/bin/env python3
"""Generate all PNG icons for 8KTube (web PWA + Android launcher).
No external deps — pure stdlib PNG encoder."""
import os, zlib, struct

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def png_chunk(tag, data):
    chunk = tag + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xffffffff)

def write_png(path, w, h, pixels):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw.extend(pixels[y*w*4:(y+1)*w*4])
    comp = zlib.compress(bytes(raw), 9)
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    with open(path, "wb") as f:
        f.write(sig)
        f.write(png_chunk(b"IHDR", ihdr))
        f.write(png_chunk(b"IDAT", comp))
        f.write(png_chunk(b"IEND", b""))

def sign(p1, p2, p3):
    return (p1[0]-p3[0])*(p2[1]-p3[1])-(p2[0]-p3[0])*(p1[1]-p3[1])

def in_tri(pt, v1, v2, v3):
    d1=sign(pt,v1,v2); d2=sign(pt,v2,v3); d3=sign(pt,v3,v1)
    has_neg=(d1<0)or(d2<0)or(d3<0)
    has_pos=(d1>0)or(d2>0)or(d3>0)
    return not(has_neg and has_pos)

def make_icon(N, rounded=True, safe=1.0):
    px = bytearray(N*N*4)
    top=(255,59,107); bot=(176,107,255)
    margin = int(N*0.10)
    r = int(N*0.24)
    cx = N*0.54; cy = N*0.5
    s = N*0.21*safe
    v1=(cx-s, cy-s); v2=(cx+s*1.18, cy); v3=(cx-s, cy+s)
    for y in range(N):
        for x in range(N):
            i=(y*N+x)*4
            alpha=255
            if rounded:
                inside=True
                if x<margin or x>=N-margin or y<margin or y>=N-margin:
                    cxr=(margin+r) if x<margin+r else ((N-margin-r) if x>=N-margin-r else None)
                    cyr=(margin+r) if y<margin+r else ((N-margin-r) if y>=N-margin-r else None)
                    if cxr is None or cyr is None:
                        inside=False
                    else:
                        dx=x-cxr; dy=y-cyr
                        if dx*dx+dy*dy>r*r: inside=False
                if not inside: alpha=0
            t=y/max(1,N-1)
            rr=int(top[0]+(bot[0]-top[0])*t)
            gg=int(top[1]+(bot[1]-top[1])*t)
            bb=int(top[2]+(bot[2]-top[2])*t)
            if in_tri((x,y),v1,v2,v3):
                rr,gg,bb,alpha=255,255,255,255
            px[i]=rr; px[i+1]=gg; px[i+2]=bb; px[i+3]=alpha
    return bytes(px)

write_png(os.path.join(ROOT,"icon-192.png"),192,192,make_icon(192,rounded=True))
write_png(os.path.join(ROOT,"icon-512.png"),512,512,make_icon(512,rounded=True))
write_png(os.path.join(ROOT,"favicon.png"),64,64,make_icon(64,rounded=True))
write_png(os.path.join(ROOT,"icon-maskable-512.png"),512,512,make_icon(512,rounded=False,safe=0.78))

dpi={'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
for d,size in dpi.items():
    folder=os.path.join(ROOT,"android","app","src","main","res","mipmap-"+d)
    os.makedirs(folder,exist_ok=True)
    write_png(os.path.join(folder,"ic_launcher.png"),size,size,make_icon(size,rounded=True))

print("icons generated")
