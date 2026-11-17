#!/usr/bin/env python3
"""Draws the layout's Settings → Look preview, layouts/haunted.png (640x400).

The SVG default backgrounds (art/haunted/manor.svg and wood.svg) with a sketch of the
layout on top: the wood sidebar with room cards and the ghost list, the tab bar, the
framed see-through terminal and the status bar. Rendered with headless Chrome, since
ImageMagick drops SVG gradients. Herdr caches images by path, so Settings may show the
old preview until Herdr restarts.

  python3 tools/layout_preview.py

CHROME picks the browser (default: Google Chrome on macOS).
"""

import os
import subprocess
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "layouts/haunted.png"
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

PAGE = """<html><head><style>
*{{box-sizing:border-box;margin:0}}
body{{width:640px;height:400px;position:relative;overflow:hidden;background:url('{art}/manor.svg') center/cover}}
.side{{position:absolute;left:0;top:0;width:96px;height:400px;background:url('{art}/wood.svg') center/cover;border-right:1px solid #07040380}}
.side::after{{content:"";position:absolute;inset:0;background:#1a110d40}}
.room{{position:absolute;left:6px;width:84px;height:34px;border-radius:5px;background:#0b081080;border:1px solid #3a2c45;z-index:1}}
.room.on{{border-color:#8fe388}}
.room i{{position:absolute;left:6px;top:7px;width:9px;height:9px;border-radius:2px;background:#22a99a}}
.room b{{position:absolute;left:20px;top:8px;height:6px;border-radius:3px;background:#d9d2e6}}
.room u{{position:absolute;left:20px;top:19px;height:4px;border-radius:2px;background:#6f6380}}
.label{{position:absolute;left:8px;height:4px;width:34px;border-radius:2px;background:#6f638099;z-index:1}}
.ghost{{position:absolute;left:8px;width:80px;height:12px;z-index:1}}
.ghost i{{position:absolute;left:0;top:2px;width:8px;height:8px;border-radius:4px}}
.ghost b{{position:absolute;left:13px;top:4px;height:4px;border-radius:2px}}
.tabs{{position:absolute;left:97px;right:0;top:0;height:16px;background:#0b0810d9}}
.tab{{position:absolute;left:4px;top:3px;width:84px;height:10px;border-radius:3px;background:#2d2036}}
.status{{position:absolute;left:97px;right:0;bottom:0;height:10px;background:#0b0810d9}}
.status b{{position:absolute;top:3px;height:4px;border-radius:2px;background:#6f6380}}
.pane{{position:absolute;left:100px;right:3px;top:19px;bottom:13px;border:2px solid #8fe388;border-radius:4px;background:#120d178c}}
.pane .head{{position:absolute;left:0;right:0;top:0;height:11px;border-bottom:1px solid #7a5a2680}}
.line{{position:absolute;left:14px;height:7px;border-radius:3px}}
</style></head><body>
<div class="side">
  <div class="label" style="top:22px"></div>
  <div class="room on" style="top:30px"><i></i><b style="width:44px"></b><u style="width:36px"></u></div>
  <div class="room" style="top:69px"><i style="background:#5b8def"></i><b style="width:50px"></b><u style="width:30px"></u></div>
  <div class="room" style="top:108px"><i style="background:#e3814f"></i><b style="width:40px"></b><u style="width:42px"></u></div>
  <div class="label" style="top:206px"></div>
  <div class="ghost" style="top:216px"><i style="background:#7fb8ff"></i><b style="width:52px;background:#cfe8c8"></b></div>
  <div class="ghost" style="top:232px"><i style="background:#6f6380"></i><b style="width:42px;background:#6f6380"></b></div>
</div>
<div class="tabs"><div class="tab"></div></div>
<div class="pane"><div class="head"></div>
  <div class="line" style="top:26px;width:190px;background:#d9d2e6b3"></div>
  <div class="line" style="top:44px;width:280px;background:#8fe388b3"></div>
  <div class="line" style="top:62px;width:130px;background:#d9d2e699"></div>
  <div class="line" style="top:82px;width:9px;height:13px;border-radius:1px;background:#ffb347"></div>
</div>
<div class="status"><b style="left:8px;width:40px"></b><b style="left:58px;width:60px"></b></div>
</body></html>
"""


def main():
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "preview.html"
        page.write_text(PAGE.format(art=(REPO / "art/haunted").as_uri()))
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
             "--force-device-scale-factor=1", "--window-size=640,400", f"--screenshot={OUT}", page.as_uri()],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Wrote {OUT.relative_to(REPO)}")


if __name__ == "__main__":
    main()
