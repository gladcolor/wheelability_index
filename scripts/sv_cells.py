"""Street View photos the study measured the sidewalks from, cut into 0.01-degree cells so the
explorer loads only the cell around a click.  usage: python sv_cells.py sw_panos.parquet out_dir
Each cell: {"d": [image dates], "p": [[panoId, lon*1e6, lat*1e6, date index], ...]}; index.json lists the cells."""
import sys, os, json, shutil
import pandas as pd
d = pd.read_parquet(sys.argv[1]); out = sys.argv[2]
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(out)
d['i'] = ((d.lng + 81.4) // .01).astype(int); d['j'] = ((d.lat - 33.7) // .01).astype(int)
cells = []
for (i, j), g in d.groupby(['i', 'j']):
    dates = sorted(g.image_date.fillna('').unique()); ix = {v: k for k, v in enumerate(dates)}
    p = [[r.panoId, round(r.lng * 1e6), round(r.lat * 1e6), ix[r.image_date or '']] for r in g.itertuples()]
    json.dump({'d': dates, 'p': p}, open(f'{out}/{i}_{j}.json', 'w'), separators=(',', ':')); cells.append(f'{i}_{j}')
json.dump(cells, open(f'{out}/index.json', 'w'), separators=(',', ':'))
size = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
print(len(d), 'photos in', len(cells), 'cells,', round(size / 1e6, 1), 'MB, largest',
      max(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) // 1000, 'kB')
