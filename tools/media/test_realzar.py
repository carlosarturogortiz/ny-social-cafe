import json
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import realzar  # noqa: E402


ITEM = {"fuente": "ny-workcafe/assets/img/croissant.webp", "nombre": "croissant",
        "modelo": "nano-banana-2", "aspect": "4:5"}


class Fake:
    """Runner falso de la CLI: registra llamadas y responde estimar/generar."""

    def __init__(self, estimado, falla_gen=None, est_salida=None):
        self.estimado = estimado
        self.falla_gen = falla_gen
        self.est_salida = est_salida  # (code, stdout) para el estimate
        self.llamadas = []

    def __call__(self, args, cwd=None, timeout=None):
        self.llamadas.append(list(args))
        if "--estimate" in args:
            if self.est_salida is not None:
                return self.est_salida[0], self.est_salida[1], "err"
            return 0, json.dumps({"amount_usd": self.estimado}), ""
        out = args[args.index("--out") + 1]
        os.makedirs(out, exist_ok=True)
        ruta = os.path.join(out, "gen.png")
        open(ruta, "wb").write(b"x")
        if self.falla_gen is not None:
            if self.falla_gen == "timeout":
                raise subprocess.TimeoutExpired(args, timeout)
            return self.falla_gen, "", "boom"
        return 0, json.dumps({"files": [ruta]}), ""


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.gasto = os.path.join(self.tmp, "gasto.json")
        self.crudo = os.path.join(self.tmp, "crudo")

    def escribe_gasto(self, total):
        json.dump({"total_usd": total, "items": []}, open(self.gasto, "w"))


class TestRealzar(Base):
    def test_rechaza_si_supera_el_tope(self):
        self.escribe_gasto(14.80)
        fake = Fake(0.30)
        cfg = {"estilo_producto": "S", "estilo_interior": "I", "lotes": {"1": [ITEM]}}
        code = realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake)
        self.assertNotEqual(code, 0)
        self.assertFalse(any("--estimate" not in c for c in fake.llamadas))
        self.assertEqual(json.load(open(self.gasto))["total_usd"], 14.80)

    def test_comando_imagen(self):
        cmd = realzar.construir_comando(ITEM, "PROMPT", "/out/lote-1")
        self.assertIn("--ref", cmd)
        self.assertEqual(cmd[cmd.index("--ref") + 1].split("/")[-1], "croissant.webp")
        i = cmd.index("--resolution")
        self.assertEqual(cmd[i + 1], "2K")
        self.assertIn("--json", cmd)
        self.assertEqual(cmd[cmd.index("--out") + 1], "/out/lote-1")
        self.assertEqual(cmd[cmd.index("--aspect-ratio") + 1], "4:5")

    def test_comando_video_sin_resolucion(self):
        v = {"fuente": "a.webp", "nombre": "v", "modelo": "kling-3.0", "aspect": "16:9", "duracion": 5}
        cmd = realzar.construir_comando(v, "P", "/o")
        self.assertIn("--first-frame", cmd)
        self.assertNotIn("--resolution", cmd)

    def test_suma_gasto(self):
        self.escribe_gasto(1.00)
        fake = Fake(0.06)
        cfg = {"estilo_producto": "S", "estilo_interior": "I", "lotes": {"1": [ITEM]}}
        code = realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake)
        self.assertEqual(code, 0)
        g = json.load(open(self.gasto))
        self.assertAlmostEqual(g["total_usd"], 1.06)
        self.assertEqual(g["items"][0]["nombre"], "croissant")
        self.assertEqual(g["items"][0]["lote"], 1)

    def test_estimate_no_toca_gasto(self):
        self.escribe_gasto(1.00)
        fake = Fake(0.06)
        cfg = {"estilo_producto": "S", "estilo_interior": "I", "lotes": {"1": [ITEM, ITEM]}}
        code = realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake, solo_estimar=True)
        self.assertEqual(code, 0)
        self.assertEqual(json.load(open(self.gasto))["total_usd"], 1.00)
        self.assertTrue(all("--estimate" in c for c in fake.llamadas))


    def _lote(self, items=None):
        return {"estilo_producto": "S", "estilo_interior": "I", "lotes": {"1": items or [ITEM]}}

    def test_solo_procesa_un_item(self):
        self.escribe_gasto(0.0)
        fake = Fake(0.06)
        otro = {**ITEM, "nombre": "parfait", "fuente": "ny-workcafe/assets/img/parfait.webp"}
        code = realzar.procesar_lote(self._lote([ITEM, otro]), 1, self.gasto, self.crudo, runner=fake,
                                     solo=["parfait"])
        self.assertEqual(code, 0)
        g = json.load(open(self.gasto))
        self.assertEqual([i["nombre"] for i in g["items"]], ["parfait"])
        self.assertTrue(all("parfait" in " ".join(c) for c in fake.llamadas))
        self.assertNotEqual(realzar.procesar_lote(self._lote(), 1, self.gasto, self.crudo, runner=fake,
                                                  solo=["nada"]), 0)

    def test_comando_video_con_ultimo_fotograma(self):
        v = {"fuente": "a.png", "ultimo": "/abs/b.png", "nombre": "v", "modelo": "kling-3.0",
             "aspect": "16:9", "duracion": 5}
        cmd = realzar.construir_comando(v, "P", "/o")
        self.assertEqual(cmd[cmd.index("--first-frame") + 1].split("/")[-1], "a.png")
        self.assertEqual(cmd[cmd.index("--last-frame") + 1], "/abs/b.png")
        sin = dict(v)
        del sin["ultimo"]
        self.assertNotIn("--last-frame", realzar.construir_comando(sin, "P", "/o"))

    def test_tope_del_lote(self):
        json.dump({"total_usd": 5.0, "items": [
            {"nombre": "x", "modelo": "kling-3.0", "lote": 7, "estimado_usd": 5.8, "archivo": ""},
            {"nombre": "y", "modelo": "kling-3.0", "lote": 1, "estimado_usd": 1.0, "archivo": ""}]},
            open(self.gasto, "w"))
        v = {"fuente": "a.png", "nombre": "v", "modelo": "kling-3.0", "aspect": "16:9", "prompt": "P"}
        fake = Fake(0.5)
        cfg_ok = {"lotes": {"7": {"tope_usd": 6.0, "items": [v]}}}
        code = realzar.procesar_lote(cfg_ok, 7, self.gasto, self.crudo, runner=fake)
        self.assertNotEqual(code, 0)
        self.assertFalse(any("--estimate" not in c for c in fake.llamadas))
        self.assertEqual(len(json.load(open(self.gasto))["items"]), 2)

    def test_prompt_literal_de_video(self):
        it = {"fuente": "ny-workcafe/assets/img/hero-bg.webp", "nombre": "hv", "modelo": "kling-3.0",
              "aspect": "16:9", "duracion": 6, "prompt": "Slow dolly-in."}
        cfg = {"estilo_producto": "P", "estilo_interior": "I", "lotes": {"6": [it]}}
        self.assertEqual(realzar.prompt_de(cfg, it), "Slow dolly-in.")
        cmd = realzar.construir_comando(it, realzar.prompt_de(cfg, it), self.tmp)
        self.assertEqual(cmd[cmd.index("--prompt") + 1], "Slow dolly-in.")

    def test_nota_se_anade_al_estilo(self):
        cfg = {"estilo_producto": "P estilo.", "estilo_interior": "I estilo.", "lotes": {}}
        self.assertEqual(realzar.prompt_de(cfg, dict(ITEM, nota="Solo el croissant.")), "P estilo. Solo el croissant.")
        self.assertEqual(realzar.prompt_de(cfg, dict(ITEM, estilo="interior", nota="Sin gente.")), "I estilo. Sin gente.")
        self.assertEqual(realzar.prompt_de(cfg, ITEM), "P estilo.")
        cmd = realzar.construir_comando(ITEM, realzar.prompt_de(cfg, dict(ITEM, nota="N.")), self.tmp)
        self.assertEqual(cmd[cmd.index("--prompt") + 1], "P estilo. N.")

    def test_prompt_vacio_es_error(self):
        cfg = {"estilo_producto": "P", "estilo_interior": "I", "lotes": {}}
        for malo in ("", "   ", None):
            with self.assertRaises(ValueError):
                realzar.prompt_de(cfg, dict(ITEM, prompt=malo))

    def test_prompt_vacio_rechaza_el_lote_sin_llamar_cli(self):
        self.escribe_gasto(0.0)
        fake = Fake(0.10)
        cfg = {"estilo_producto": "P", "estilo_interior": "I", "lotes": {"1": [dict(ITEM, prompt="")]}}
        self.assertNotEqual(realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake), 0)
        self.assertNotEqual(realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake, solo_estimar=True), 0)
        self.assertEqual(fake.llamadas, [])

    def test_prompt_compartido(self):
        cfg = {"estilo_producto": "P", "estilo_interior": "I", "prompts": {"hv": "Slow dolly-in."}, "lotes": {}}
        self.assertEqual(realzar.prompt_de(cfg, dict(ITEM, prompt_ref="hv")), "Slow dolly-in.")
        for malo in ({"prompts": {"hv": ""}}, {"prompts": {}}, {}):
            with self.assertRaises(ValueError):
                realzar.prompt_de(dict(cfg, **malo) if malo else {k: v for k, v in cfg.items() if k != "prompts"},
                                  dict(ITEM, prompt_ref="hv"))

    def test_lotes_json_prompts_resuelven(self):
        aqui = os.path.dirname(os.path.abspath(__file__))
        cfg = json.load(open(os.path.join(aqui, "lotes.json")))
        for items in cfg["lotes"].values():
            for it in realzar.items_de(items):
                self.assertTrue(realzar.prompt_de(cfg, it).strip(), it["nombre"])
        videos = {it["nombre"]: realzar.prompt_de(cfg, it) for it in cfg["lotes"]["6"]}
        self.assertEqual(videos["hero-video-16x9"], videos["hero-video-9x16"])
        self.assertTrue(videos["hero-video-16x9"].startswith("Slow steady dolly-in"))

    def test_prohibidas_en_comando(self):
        for n in ("cafe1", "cafe2", "cafe3", "cafe4", "cafe6"):
            with self.assertRaises(ValueError):
                realzar.construir_comando({**ITEM, "fuente": f"x/{n}.webp"}, "P", "/o")

    def test_cafe3_prohibida(self):
        # cafe3 muestra a una barista: nunca a la IA.
        self.assertTrue(realzar.prohibida("ny-workcafe/assets/img/cafe3.webp"))

    def test_prohibida_sin_distinguir_mayusculas(self):
        for f in ("x/CAFE1.webp", "x/Cafe3.WEBP", "/abs/CaFe6.jpg"):
            self.assertTrue(realzar.prohibida(f), f)
        self.assertFalse(realzar.prohibida("x/croissant.webp"))

    def test_lotes_json_sin_fotos_prohibidas(self):
        aqui = os.path.dirname(os.path.abspath(__file__))
        cfg = json.load(open(os.path.join(aqui, "lotes.json")))
        malas = [it["fuente"] for items in cfg["lotes"].values() for it in realzar.items_de(items)
                 if realzar.prohibida(it["fuente"])]
        self.assertEqual(malas, [])

    def test_gasto_guarda_ruta_relativa(self):
        self.escribe_gasto(0.0)
        crudo = os.path.join(realzar.RAIZ, "tools", "media", "crudo-test-" + os.path.basename(self.tmp))
        try:
            code = realzar.procesar_lote(self._lote(), 1, self.gasto, crudo, runner=Fake(0.06))
            self.assertEqual(code, 0)
            archivo = json.load(open(self.gasto))["items"][0]["archivo"]
            self.assertFalse(os.path.isabs(archivo), archivo)
            self.assertTrue(archivo.startswith(os.path.join("tools", "media", "crudo-test-")), archivo)
            self.assertTrue(os.path.exists(os.path.join(realzar.RAIZ, archivo)))
        finally:
            import shutil
            shutil.rmtree(crudo, ignore_errors=True)

    def test_relativa(self):
        self.assertEqual(realzar.relativa(os.path.join(realzar.RAIZ, "tools/media/crudo/a.png")),
                         os.path.join("tools", "media", "crudo", "a.png"))
        self.assertEqual(realzar.relativa(""), "")
        self.assertEqual(realzar.relativa("tools/x.png"), "tools/x.png")

    def test_gasto_json_sin_rutas_absolutas(self):
        aqui = os.path.dirname(os.path.abspath(__file__))
        g = json.load(open(os.path.join(aqui, "gasto.json")))
        self.assertEqual([i["archivo"] for i in g["items"] if os.path.isabs(i.get("archivo", ""))], [])

    def test_prohibidas_en_lote_sin_llamar_cli(self):
        self.escribe_gasto(0.0)
        fake = Fake(0.06)
        cfg = self._lote([ITEM, {**ITEM, "nombre": "cafe4", "fuente": "ny-workcafe/assets/img/cafe4.webp"}])
        for solo in (False, True):
            self.assertNotEqual(realzar.procesar_lote(cfg, 1, self.gasto, self.crudo, runner=fake,
                                                      solo_estimar=solo), 0)
        self.assertEqual(fake.llamadas, [])

    def test_fallo_generacion_registra_gasto(self):
        self.escribe_gasto(1.0)
        fake = Fake(0.06, falla_gen=4)
        code = realzar.procesar_lote(self._lote(), 1, self.gasto, self.crudo, runner=fake)
        self.assertEqual(code, 4)
        g = json.load(open(self.gasto))
        self.assertAlmostEqual(g["total_usd"], 1.06)
        self.assertTrue(g["items"][0]["fallo"])
        self.assertEqual(g["items"][0]["archivo"], "")

    def test_timeout_generacion_registra_gasto(self):
        self.escribe_gasto(1.0)
        fake = Fake(0.06, falla_gen="timeout")
        code = realzar.procesar_lote(self._lote(), 1, self.gasto, self.crudo, runner=fake)
        self.assertNotEqual(code, 0)
        g = json.load(open(self.gasto))
        self.assertAlmostEqual(g["total_usd"], 1.06)
        self.assertTrue(g["items"][0]["fallo"])

    def test_timeouts_configurados(self):
        self.assertEqual(realzar.TIMEOUT_IMAGEN, 900)
        self.assertEqual(realzar.TIMEOUT_VIDEO, 1800)

    def _estimado_malo(self, fake):
        self.escribe_gasto(1.0)
        code = realzar.procesar_lote(self._lote(), 1, self.gasto, self.crudo, runner=fake)
        self.assertNotEqual(code, 0)
        self.assertTrue(all("--estimate" in c for c in fake.llamadas))
        self.assertEqual(json.load(open(self.gasto)), {"total_usd": 1.0, "items": []})

    def test_estimado_nan(self):
        self._estimado_malo(Fake(0, est_salida=(0, '{"amount_usd": NaN}')))

    def test_estimado_negativo_o_cero(self):
        self._estimado_malo(Fake(0, est_salida=(0, '{"amount_usd": -1}')))
        self._estimado_malo(Fake(0, est_salida=(0, '{"amount_usd": 0}')))

    def test_estimado_no_parseable(self):
        self._estimado_malo(Fake(0, est_salida=(0, "no es json")))

    def test_estimado_salida_no_cero(self):
        self._estimado_malo(Fake(0, est_salida=(3, "")))


if __name__ == "__main__":
    unittest.main()
