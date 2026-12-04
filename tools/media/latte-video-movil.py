#!/usr/bin/env python3
# RETIRADO (2026-12-03): el gancho en vídeo de la home ya no existe (la home usa la secuencia de banners.py). Solo histórico.
"""Fotogramas 8:7 (1024x896) del vídeo móvil a partir de los 1920x1080 de latte-video.sh.
Uso: latte-video-movil.py <carpeta con 001.png...> <carpeta de salida>
Recorte animado (centrado, alto completo): 1500 px de ancho al inicio (la máquina), se cierra a 1234 px
en 1,1 s, se mantiene hasta 3,9 s y se abre a 1700 px hasta 4,7 s (los tres vasos). Si el recorte es más
bajo que 896 px, arriba y abajo se rellenan estirando la fila del borde (sin costuras)."""
import subprocess, os, sys
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
def ss(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)
def ancho(i):
    t = i / 30
    w = 1500 + (1234 - 1500) * ss(t / 1.1)
    if t > 3.9: w = 1234 + (1700 - 1234) * ss((t - 3.9) / 0.8)
    return w
n = len([f for f in os.listdir(src) if f.endswith('.png')])
for i in range(n):
    cw = round(ancho(i)); h = round(1080 * 1024 / cw); x = (1920 - cw) // 2
    if h >= 896:
        fc = f"[0]crop={cw}:1080:{x}:0,scale=1024:896:flags=lanczos[o]"
    else:
        h -= h % 2; pt = (896 - h) // 2; pb = 896 - h - pt
        fc = (f"[0]crop={cw}:1080:{x}:0,scale=1024:{h}:flags=lanczos,split=3[a][b][c];"
              f"[b]crop=1024:1:0:0,scale=1024:{pt}[t];[c]crop=1024:1:0:{h-1},scale=1024:{pb}[u];[t][a][u]vstack=3[o]")
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{src}/{i+1:03d}.png', '-filter_complex', fc,
                    '-map', '[o]', f'{dst}/{i+1:03d}.png'], check=True)
