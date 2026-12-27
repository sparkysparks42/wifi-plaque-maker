"""Checks that every exported model is watertight, that the dark part stands exactly on a solid base,
and that the QR code decodes from the 3D shape.
Setup: pip install trimesh scipy networkx lxml shapely rtree numpy opencv-python-headless zxing-cpp"""
import json, re, sys
from pathlib import Path
import cv2, numpy as np, trimesh, zxingcpp
out = Path(__file__).resolve().parent / "out"; bad = 0
esc = lambda s: re.sub(r'([\\;,:"])', r'\\\1', s)
for i, (ssid, pw) in enumerate(json.loads((out / "cases.json").read_text(encoding="utf-8"))):
    L, D = (trimesh.load(out / f"{i}-guest-wifi-{k}.stl") for k in ("light", "dark"))
    parts = list(trimesh.load(out / f"{i}-guest-wifi-plaque.3mf").geometry.values())
    W, H, T = L.extents
    slab = L.section(plane_origin=[0, 0, T / 2], plane_normal=[0, 0, 1]).to_2D()[0].area * T
    k = 12; im = np.full((int(H * k), int(W * k)), 255, np.uint8)
    edges = D.section(plane_origin=[0, 0, D.bounds[:, 2].mean()], plane_normal=[0, 0, 1]).discrete
    cv2.fillPoly(im, [np.round(np.c_[e[:, 0] * k, (H - e[:, 1]) * k] * 16).astype(np.int32) for e in edges], 0, shift=4)
    r = zxingcpp.read_barcodes(im)
    ok = (len(parts) == 2 and all(m.is_watertight and m.is_winding_consistent for m in parts)
          and abs(L.volume - slab) / slab < 1e-3 and D.volume > 0
          and L.bounds[0][2] == 0 and abs(D.bounds[0][2] - T) < 1e-5
          and bool(r) and r[0].text == f"WIFI:T:WPA;S:{esc(ssid)};P:{esc(pw)};;")
    bad += not ok; print(i, "ok" if ok else "FAILED")
print("Failed:", bad); sys.exit(bool(bad))
