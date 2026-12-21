"""Cut the house points into Mapbox vector tiles, so the browser loads only the tiles in view.

usage: python house_tiles.py site/app/data/houses.bin site/app/data/ho
Feature id is the house index + 1. Properties a, b, c, d are the four component scores (0-1).
Tiles are 512 px, so map zoom 13 reads tile zoom 12. Low zoom tiles keep one house per
CELL tile units; zoom 13 keeps every house. The map overzooms past 13 (map zoom 14).
"""
import sys, os, math, struct, shutil
import numpy as np

EXT = 4096
Z0, Z1 = int(os.environ.get('Z0', 7)), int(os.environ.get('Z1', 13))
Q = int(os.environ.get('Q', 10))  # scores kept in steps of Q / 10000, so 0.001: under 0.1 index points
CELL = {7: 16, 8: 16, 9: 16, 10: 16, 11: 16, 12: 12}  # tile units per kept house; 8 units are 1 screen pixel at 512-px tiles

def varint(v):
    out = bytearray()
    while True:
        b = v & 0x7F; v >>= 7
        if v: out.append(b | 0x80)
        else: out.append(b); return bytes(out)

def key(field, wire): return varint((field << 3) | wire)
def ld(field, payload): return key(field, 2) + varint(len(payload)) + payload
def zz(v): return (v << 1) ^ (v >> 31)

def read(path):
    b = open(path, 'rb').read(); n = struct.unpack_from('<I', b, 0)[0]; o = 4
    def arr(dt, k):
        nonlocal o
        a = np.frombuffer(b, dt, k, o); o += a.nbytes; return a
    x = arr('<i4', n); y = arr('<i4', n); a = arr('<u2', n); bb = arr('<u2', n); c = arr('<u2', n); d = arr('<u2', n)
    return n, x / 1e6, y / 1e6, np.stack([a, bb, c, d], 1)

def merc(lon, lat):
    x = (lon + 180) / 360
    s = np.sin(np.radians(lat)); y = 0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)
    return x, y

def layer(ids, px, py, sc):
    keys = [b'a', b'b', b'c', b'd']; feats = bytearray()
    q = (sc.astype(np.int64) + Q // 2) // Q  # scores in steps of Q / 10000
    u, cnt = np.unique(q, return_counts=True); u = u[np.argsort(-cnt, kind='stable')]
    vals = {int(v): j for j, v in enumerate(u)}
    for i, X, Y, s in zip(ids, px, py, q):
        tags = []
        for k in range(4):
            tags += [k, vals[int(s[k])]]
        t = b''.join(varint(q) for q in tags)
        g = varint((1 & 7) | (1 << 3)) + varint(zz(int(X))) + varint(zz(int(Y)))
        f = key(1, 0) + varint(int(i) + 1) + ld(2, t) + key(3, 0) + varint(1) + ld(4, g)
        feats += ld(2, f)
    body = key(15, 0) + varint(2) + ld(1, b'houses') + bytes(feats)
    body += b''.join(ld(3, k) for k in keys)
    # values as doubles, most common first so their indexes take one byte
    body += b''.join(ld(4, key(3, 1) + struct.pack('<d', v * Q / 1e4)) for v in vals)
    body += key(5, 0) + varint(EXT)
    return ld(3, body)

def main(src, out):
    n, lon, lat, sc = read(src)
    mx, my = merc(lon, lat)
    if os.path.isdir(out): shutil.rmtree(out)
    files = total = 0; biggest = (0, '')
    for z in range(Z0, Z1 + 1):
        N = 2 ** z; gx = mx * N; gy = my * N
        tx = np.floor(gx).astype(int); ty = np.floor(gy).astype(int)
        lx = np.round((gx - tx) * EXT).astype(int); ly = np.round((gy - ty) * EXT).astype(int)
        order = np.lexsort((ly, lx, ty, tx))
        keep = np.ones(n, bool)
        if z in CELL:
            C = CELL[z]; cell = (tx * N + ty) * 2**26 + (lx // C) * 8192 + (ly // C)
            _, first = np.unique(cell, return_index=True); keep[:] = False; keep[first] = True
        idx = order[keep[order]]
        t = tx[idx] * N + ty[idx]
        cuts = np.flatnonzero(np.diff(t)) + 1
        for g in np.split(idx, cuts):
            X, Y = tx[g[0]], ty[g[0]]
            data = layer(g, lx[g], ly[g], sc[g])
            d = os.path.join(out, str(z), str(X)); os.makedirs(d, exist_ok=True)
            p = os.path.join(d, f'{Y}.pbf'); open(p, 'wb').write(data)
            files += 1; total += len(data)
            if len(data) > biggest[0]: biggest = (len(data), f'{z}/{X}/{Y}')
        print(f'z{z}: {len(cuts)+1} tiles, {keep.sum()} houses')
    import gzip; gz = sum(len(gzip.compress(open(os.path.join(r, f), 'rb').read())) for r, _, fs in os.walk(out) for f in fs)
    print(f'{files} tiles, {total/1e6:.1f} MB ({gz/1e6:.1f} MB gzipped), largest {biggest[0]/1e3:.0f} kB at {biggest[1]}')
    print('bounds', lon.min(), lat.min(), lon.max(), lat.max())

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
