"""Junta os quadros de hero3d_anim.py nas duas folhas do jogo (calmo e combate), em WebP.
Uso: blender -b --python tools/hero3d_folha.py -- PASTA_DOS_QUADROS assets/hero_3d      (ou assets/hero_f_3d)
"""
import bpy, sys, os
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
CELL, COLS = 208, 16
DIRS = ('down', 'downSide', 'side', 'upSide', 'up')
SHEETS = {'calm': (('calm_idle', 16), ('calm_run', 32), ('sheathe', 8), ('emote', 16)),
          'combat': (('idle', 16), ('run', 32), ('attack1', 16), ('attack2', 16), ('attack3', 16), ('death', 12))}
for sheet, anims in SHEETS.items():
    rows = sum(-(-n // COLS) * len(DIRS) for _, n in anims)
    px = np.zeros((rows * CELL, COLS * CELL, 4), np.float32); row = 0
    for anim, n in anims:
        print(sheet, anim, 'linha', row)
        for d in DIRS:
            for i in range(n):
                img = bpy.data.images.load(os.path.abspath(os.path.join(SRC, f'{anim}_{d}_{i:02d}.png')))
                a = np.empty(CELL * CELL * 4, np.float32); img.pixels.foreach_get(a); bpy.data.images.remove(img)
                top = (row + i // COLS) * CELL; left = (i % COLS) * CELL
                px[rows * CELL - top - CELL: rows * CELL - top, left: left + CELL] = a.reshape(CELL, CELL, 4)
            row += -(-n // COLS)
    out = bpy.data.images.new(sheet, COLS * CELL, rows * CELL, alpha=True)
    out.pixels.foreach_set(px.ravel()); out.file_format = 'WEBP'; out.filepath_raw = os.path.abspath(f'{OUT}_{sheet}.webp')
    out.save(quality=90)
    print('FOLHA', out.filepath_raw, COLS * CELL, rows * CELL)
