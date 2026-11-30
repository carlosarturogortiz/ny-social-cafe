#!/usr/bin/env python3
"""Envía las fotos reales a la CLI del estudio para re-fotografiarlas, con tope de gasto."""
import argparse
import json
import math
import os
import subprocess
import sys

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ESTUDIO = "/Users/dawood/Desktop/Carlos Mac/contenido"
PYTHON = os.path.join(ESTUDIO, ".venv/bin/python")
GENMEDIA = os.path.join(ESTUDIO, ".claude/skills/ai-media-gen/scripts/genmedia.py")
TOPE_USD = 15.0
MODELOS_VIDEO = {"kling-3.0", "dop"}
PROHIBIDAS = {"cafe1", "cafe2", "cafe3", "cafe4", "cafe6"}  # fotos con personas: nunca a la IA
TIMEOUT_IMAGEN = 900
TIMEOUT_VIDEO = 1800
TIMEOUT_ESTIMAR = 120


def runner_real(args, cwd=None, timeout=None):
    try:
        p = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return 124, "", f"timeout tras {timeout}s"
    return p.returncode, p.stdout, p.stderr


def prohibida(fuente):
    return os.path.splitext(os.path.basename(fuente))[0].lower() in PROHIBIDAS


def relativa(ruta):
    """Ruta relativa a la raíz del repo (para gasto.json); vacía o ajena se deja como está."""
    if not ruta or not os.path.isabs(ruta):
        return ruta
    rel = os.path.relpath(ruta, RAIZ)
    return ruta if rel.startswith("..") else rel


def es_video(item):
    return item["modelo"] in MODELOS_VIDEO


def construir_comando(item, prompt, carpeta, estimar=False):
    fuente = item["fuente"]
    if prohibida(fuente):
        raise ValueError(f"fuente prohibida (fotos con personas): {fuente}")
    if not os.path.isabs(fuente):
        fuente = os.path.join(RAIZ, fuente)
    video = es_video(item)
    cmd = [PYTHON, GENMEDIA, "video" if video else "image",
           "--model", item["modelo"], "--prompt", prompt,
           "--first-frame" if video else "--ref", fuente,
           "--aspect-ratio", item["aspect"]]
    if video and item.get("ultimo"):
        ultimo = item["ultimo"]
        cmd += ["--last-frame", ultimo if os.path.isabs(ultimo) else os.path.join(RAIZ, ultimo)]
    if video:
        cmd += ["--duration", str(item.get("duracion", 5)), "--mode", "pro", "--no-audio"]
    else:
        cmd += ["--resolution", "2K"]
    cmd += ["--out", carpeta, "--json"]
    if estimar:
        cmd.append("--estimate")
    return cmd


def prompt_de(cfg, item):
    """Prompt del ítem. Tres formas, en este orden:
    - "prompt_ref": nombre de un prompt compartido en cfg["prompts"] (p. ej. el del vídeo del hero).
    - "prompt": prompt literal (vídeo), sin estilo de producto/interior.
    - si no, el estilo (producto o interior) seguido de la "nota" del ítem, si la hay.
    Un "prompt" o un prompt compartido vacío es un error (ValueError): no cae al estilo en silencio."""
    nombre = item.get("nombre", "?")
    if "prompt_ref" in item:
        ref = item["prompt_ref"]
        prompt = cfg.get("prompts", {}).get(ref)
        if not isinstance(prompt, str) or not prompt.strip():
            raise ValueError(f'{nombre}: "prompt_ref" "{ref}" no existe o está vacío en "prompts"')
        return prompt.strip()
    if "prompt" in item:
        if not isinstance(item["prompt"], str) or not item["prompt"].strip():
            raise ValueError(f'{nombre}: "prompt" vacío')
        return item["prompt"].strip()
    estilo = cfg["estilo_interior" if item.get("estilo") == "interior" else "estilo_producto"]
    nota = item.get("nota", "")
    return f"{estilo} {nota}".strip()


def items_de(lote):
    """Ítems de un lote: lista, o dict {"tope_usd": n, "items": [...]}."""
    return lote["items"] if isinstance(lote, dict) else lote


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
    try:
        code, out, err = runner(construir_comando(item, prompt, carpeta, True), cwd=ESTUDIO,
                                timeout=TIMEOUT_ESTIMAR)
    except subprocess.TimeoutExpired:
        raise RuntimeError("estimate: timeout")
    if code != 0:
        raise RuntimeError(f"estimate falló ({code}): {err.strip()[:300]}")
    try:
        est = float(json.loads(out)["amount_usd"])
    except (ValueError, KeyError, TypeError) as e:
        raise RuntimeError(f"estimate no interpretable: {e}")
    if not (math.isfinite(est) and est > 0):
        raise RuntimeError(f"estimate inválido: {est}")
    return est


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


def procesar_lote(cfg, lote, ruta_gasto, base_crudo, runner=runner_real, solo_estimar=False, solo=None):
    items = cfg["lotes"][str(lote)]
    tope_lote = items.get("tope_usd") if isinstance(items, dict) else None
    items = items_de(items)
    if solo:
        items = [it for it in items if it["nombre"] in solo]
        if not items:
            print(f"ningún ítem coincide con --solo {solo}", file=sys.stderr)
            return 1
    carpeta = os.path.join(base_crudo, f"lote-{lote}")
    for it in items:
        if prohibida(it["fuente"]):
            print(f"RECHAZADO: {it['fuente']} es una foto con personas (prohibida)", file=sys.stderr)
            return 1
    for it in items:
        try:
            prompt_de(cfg, it)
        except ValueError as e:
            print(f"RECHAZADO: {e}", file=sys.stderr)
            return 1
    if solo_estimar:
        total = 0.0
        for it in items:
            try:
                est = estimar(it, prompt_de(cfg, it), carpeta, runner)
            except RuntimeError as e:
                print(f"{it['nombre']}: {e}", file=sys.stderr)
                return 1
            print(f"{it['nombre']}: ~US${est:.2f}")
            total += est
        print(f"TOTAL lote {lote}: ~US${total:.2f}")
        return 0
    for it in items:
        gasto = leer_gasto(ruta_gasto)
        prompt = prompt_de(cfg, it)
        try:
            est = estimar(it, prompt, carpeta, runner)
        except RuntimeError as e:
            print(f"{it['nombre']}: {e}", file=sys.stderr)
            return 1
        if gasto["total_usd"] + est > TOPE_USD:
            print(f"RECHAZADO: {gasto['total_usd']:.2f} + {est:.2f} supera el tope de {TOPE_USD:.2f}",
                  file=sys.stderr)
            return 1
        if tope_lote is not None:
            del_lote = sum(i["estimado_usd"] for i in gasto["items"] if i.get("lote") == int(lote))
            if del_lote + est > tope_lote:
                print(f"RECHAZADO: lote {lote}: {del_lote:.2f} + {est:.2f} supera el sub-tope de "
                      f"{tope_lote:.2f}", file=sys.stderr)
                return 1
        os.makedirs(carpeta, exist_ok=True)
        try:
            code, out, err = runner(construir_comando(it, prompt, carpeta), cwd=ESTUDIO,
                                    timeout=TIMEOUT_VIDEO if es_video(it) else TIMEOUT_IMAGEN)
        except subprocess.TimeoutExpired:
            code, out, err = 124, "", "timeout"
        if code != 0:
            # puede haberse facturado: se registra el estimado de forma conservadora
            gasto["items"].append({"nombre": it["nombre"], "modelo": it["modelo"], "lote": int(lote),
                                   "estimado_usd": est, "archivo": "", "fallo": True})
            gasto["total_usd"] += est
            guardar_gasto(ruta_gasto, gasto)
            print(f"AVISO {it['nombre']}: la CLI falló ({code}): {err.strip()[:300]}. "
                  f"Coste real desconocido; se contó {est:.2f} USD por precaución.", file=sys.stderr)
            return code
        try:
            archivos = archivos_de(json.loads(out))
        except ValueError:
            archivos = []
        archivo = relativa(archivos[0]) if archivos else ""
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
    ap.add_argument("--solo", action="append", help="procesar solo este nombre (repetible)")
    a = ap.parse_args(argv)
    aqui = os.path.dirname(os.path.abspath(__file__))
    cfg = json.load(open(os.path.join(aqui, "lotes.json")))
    return procesar_lote(cfg, a.lote, os.path.join(aqui, "gasto.json"),
                         os.path.join(aqui, "crudo"), solo_estimar=a.estimate, solo=a.solo)


if __name__ == "__main__":
    sys.exit(main())
