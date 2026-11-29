import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import realzar  # noqa: E402


ITEM = {"fuente": "ny-workcafe/assets/img/croissant.webp", "nombre": "croissant",
        "modelo": "nano-banana-2", "aspect": "4:5"}


class Fake:
    """Runner falso de la CLI: registra llamadas y responde estimar/generar."""

    def __init__(self, estimado):
        self.estimado = estimado
        self.llamadas = []

    def __call__(self, args, cwd=None):
        self.llamadas.append(list(args))
        if "--estimate" in args:
            return 0, json.dumps({"amount_usd": self.estimado}), ""
        out = args[args.index("--out") + 1]
        os.makedirs(out, exist_ok=True)
        ruta = os.path.join(out, "gen.png")
        open(ruta, "wb").write(b"x")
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


if __name__ == "__main__":
    unittest.main()
