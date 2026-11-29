#!/usr/bin/env python3
"""Envía las fotos reales a la CLI del estudio para re-fotografiarlas, con tope de gasto."""
import argparse
import json
import os
import subprocess
import sys

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ESTUDIO = "/Users/dawood/Desktop/Carlos Mac/contenido"
PYTHON = os.path.join(ESTUDIO, ".venv/bin/python")
GENMEDIA = os.path.join(ESTUDIO, ".claude/skills/ai-media-gen/scripts/genmedia.py")
TOPE_USD = 15.0
MODELOS_VIDEO = {"kling-3.0", "dop"}


def runner_real(args, cwd=None):
    p = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
    return p.returncode, p.stdout, p.stderr


def es_video(item):
    return item["modelo"] in MODELOS_VIDEO


def construir_comando(item, prompt, carpeta, estimar=False):
    fuente = item["fuente"]
    if not os.path.isabs(fuente):
        fuente = os.path.join(RAIZ, fuente)
    video = es_video(item)
    cmd = [PYTHON, GENMEDIA, "video" if video else "image",
           "--model", item["modelo"], "--prompt", prompt,
           "--first-frame" if video else "--ref", fuente,
           "--aspect-ratio", item["aspect"]]
    if video:
        cmd += ["--duration", str(item.get("duracion", 5)), "--mode", "pro", "--no-audio"]
    else:
        cmd += ["--resolution", "2K"]
    cmd += ["--out", carpeta, "--json"]
    if estimar:
        cmd.append("--estimate")
    return cmd


def prompt_de(cfg, item):
    estilo = cfg["estilo_interior" if item.get("estilo") == "interior" else "estilo_producto"]
    nota = item.get("nota", "")
    return f"{estilo} {nota}".strip()


def leer_gasto(ruta):
    if os.path.exists(ruta):
        return json.load(open(ruta))
    return {"total_usd": 0.0, "items": []}


def guardar_gasto(ruta, g):
    g["total_usd"] = round(g["total_usd"], 4)
    with open(ruta, "w") as f:
        json.dump(g, f, indent=2, ensure_ascii=False)
        f.write("\n")


def estimar(item, prompt, carpeta, runner):
    code, out, err = runner(construir_comando(item, prompt, carpeta, True), cwd=ESTUDIO)
    if code != 0:
        raise RuntimeError(f"estimate falló ({code}): {err.strip()[:300]}")
    return float(json.loads(out)["amount_usd"])


def archivos_de(datos):
    """Busca rutas de fichero en cualquier punto del JSON de salida."""
    res = []
    if isinstance(datos, str):
        if datos.lower().endswith((".png", ".webp", ".jpg", ".jpeg", ".mp4")):
            res.append(datos)
    elif isinstance(datos, dict):
        for v in datos.values():
            res += archivos_de(v)
    elif isinstance(datos, list):
        for v in datos:
            res += archivos_de(v)
    return res


def procesar_lote(cfg, lote, ruta_gasto, base_crudo, runner=runner_real, solo_estimar=False):
    items = cfg["lotes"][str(lote)]
    carpeta = os.path.join(base_crudo, f"lote-{lote}")
    if solo_estimar:
        total = 0.0
        for it in items:
            est = estimar(it, prompt_de(cfg, it), carpeta, runner)
            print(f"{it['nombre']}: ~US${est:.2f}")
            total += est
        print(f"TOTAL lote {lote}: ~US${total:.2f}")
        return 0
    for it in items:
        gasto = leer_gasto(ruta_gasto)
        prompt = prompt_de(cfg, it)
        est = estimar(it, prompt, carpeta, runner)
        if gasto["total_usd"] + est > TOPE_USD:
            print(f"RECHAZADO: {gasto['total_usd']:.2f} + {est:.2f} supera el tope de {TOPE_USD:.2f}",
                  file=sys.stderr)
            return 1
        os.makedirs(carpeta, exist_ok=True)
        code, out, err = runner(construir_comando(it, prompt, carpeta), cwd=ESTUDIO)
        if code != 0:
            print(f"{it['nombre']}: la CLI salió con {code}: {err.strip()[:300]}", file=sys.stderr)
            return code
        try:
            archivos = archivos_de(json.loads(out))
        except ValueError:
            archivos = []
        archivo = archivos[0] if archivos else ""
        gasto["items"].append({"nombre": it["nombre"], "modelo": it["modelo"], "lote": int(lote),
                               "estimado_usd": est, "archivo": archivo})
        gasto["total_usd"] += est
        guardar_gasto(ruta_gasto, gasto)
        print(f"{it['nombre']}: OK {archivo} (total {gasto['total_usd']:.2f})")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--lote", type=int, required=True)
    ap.add_argument("--estimate", action="store_true")
    a = ap.parse_args(argv)
    aqui = os.path.dirname(os.path.abspath(__file__))
    cfg = json.load(open(os.path.join(aqui, "lotes.json")))
    return procesar_lote(cfg, a.lote, os.path.join(aqui, "gasto.json"),
                         os.path.join(aqui, "crudo"), solo_estimar=a.estimate)


if __name__ == "__main__":
    sys.exit(main())
