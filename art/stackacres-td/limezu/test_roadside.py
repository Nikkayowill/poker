"""Run the Country Road exporter with synthetic sprites and disposable neighbour maps."""
import json
from pathlib import Path
import runpy
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from PIL import Image


def export_road(foot_left):
    def sprite(path):
        if "Street_Lamp_2" in path:
            # The exporter crops the sprite, then checks the bottom six rows for collisions.
            lamp = Image.new("RGBA", (28, 59))
            lamp.paste("white", (0, 0, 28, 53))
            lamp.paste("white", (foot_left, 53, 28, 59))
            return lamp
        if "Autotiles" in path:
            return Image.new("RGBA", (192, 1216), "black")
        return Image.new("RGBA", (16, 16))

    script = Path(__file__).with_name("roadside.py")
    with TemporaryDirectory() as root:
        # The script also retargets both neighbours' gates in place.
        areas = Path(root) / "public/stackacres-td/areas"
        for name, other in [("city", "homestead"), ("homestead", "city")]:
            (areas / name).mkdir(parents=True)
            gate = dict(to=other, x=48, y=20, h=24)
            (areas / name / "area.json").write_text(json.dumps({"exits": [gate]}))
        sign = Path(root) / "mfarm/16x16/Single_Files_16x16/Props_and_Buildings_16x16/Sign_1_16x16.png"
        sign.parent.mkdir(parents=True)
        sign.touch()
        with (
            patch.object(sys, "argv", [str(script), root, root]),
            patch.object(sys, "path", sys.path.copy()),
            patch("PIL.Image.open", sprite),
            patch("glob.glob", lambda pattern: [pattern]),
        ):
            runpy.run_path(str(script))
        return json.loads((areas / "roadside/area.json").read_text())


class RoadsideLamps(unittest.TestCase):
    def test_lights_follow_lamps_that_clear_the_shelter(self):
        # The shipped foot spans tiles 22 and 23. A narrower one clears reserved tile 22.
        for foot_left, clears in [(16, False), (21, True)]:
            with self.subTest(foot_left=foot_left):
                area = export_road(foot_left)
                posts = [(p["x"], p["y"]) for p in area["props"] if (p["w"], p["h"]) == (28, 59)]
                lights = [(light["x"], light["y"]) for light in area["lights"] if light["kind"] == "lamp"]
                self.assertCountEqual(posts, [(90, 105), (90, 198)] + ([(362, 124)] if clears else []))
                self.assertCountEqual(lights, [(82, 65), (82, 157)] + ([(354, 84)] if clears else []))


if __name__ == "__main__":
    unittest.main()
