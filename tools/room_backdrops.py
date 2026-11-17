#!/usr/bin/env python3
"""Draws the room backdrops The House puts behind each space row.

Writes mods/haunted-rooms/backdrops/<room>-<VERSION>.svg. Herdr caches images by
path, so bump VERSION here and BACKDROP_VERSION in mods/haunted-rooms/main.js
together whenever the art changes.

  python3 tools/room_backdrops.py
"""

import math
import random
from pathlib import Path

VERSION = 2
# Each scene is drawn on a 640x72 wall (floor from y 58), then scaled up by SCALE:
# the files are 960x108, floor from y 87. main.js's ROOM_HEIGHT, FLOOR and
# BACKDROP_WIDTH are these scaled sizes.
W, H = 640, 72
FLOOR = 58  # where the floor starts, before scaling; creatures stand on it
SCALE = 1.5
# How far each scene moves left, before scaling, so its best part is in a ~280px row.
SHIFTS = {"library": 150, "attic": 310, "cellar": 330, "ballroom": 200,
          "kitchen": 290, "crypt": 180, "conservatory": 280, "study": 262,
          "laboratory": 225, "graveyard": 190}
OUT = Path(__file__).resolve().parent.parent / "mods/haunted-rooms/backdrops"

# Shared with the hallway: candle amber, aged gold, bone white.
AMBER = "#ffb347"
GOLD = "#7a5a26"
BONE = "#e8dcc0"


def glow(id_, color, opacity):
    return (f'<radialGradient id="{id_}" cx="0.5" cy="0.5" r="0.5">'
            f'<stop offset="0" stop-color="{color}" stop-opacity="{opacity}"/>'
            f'<stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient>')


def candle(x, y):
    """A wall sconce like the hallway's: holder, candle, flame."""
    return (f'<circle cx="{x}" cy="{y + 11}" r="26" fill="url(#candle)"/>'
            f'<path d="M{x - 6} {y + 21}h12l-2 6h-8z" fill="{GOLD}"/>'
            f'<rect x="{x - 2}" y="{y + 27}" width="4" height="7" fill="{GOLD}"/>'
            f'<rect x="{x - 3}" y="{y + 10}" width="6" height="11" fill="{BONE}"/>'
            f'<path d="M{x} {y}c-2 3-3 5-3 6a3 3 0 0 0 6 0c0-1-1-3-3-6z" fill="{AMBER}"/>')


def planks(top, color, seam, rng, width=48):
    out = [f'<rect y="{top}" width="{W}" height="{H - top}" fill="{color}"/>']
    out.append(f'<rect y="{top}" width="{W}" height="1.5" fill="{GOLD}" opacity="0.55"/>')
    for row, y in enumerate(range(top + 5, H, 5)):
        out.append(f'<rect y="{y}" width="{W}" height="0.8" fill="{seam}"/>')
        off = (row * 17) % width
        for x in range(off, W, width + rng.randint(-6, 6)):
            out.append(f'<rect x="{x}" y="{y - 5}" width="0.8" height="5" fill="{seam}"/>')
    return "".join(out)


def svg(name, defs, body):
    # Sidebar rows are much narrower than the wall: shift the scene left so its best
    # part shows, and repeat it so wide sidebars aren't empty. Behind the name and
    # git line (top left) it's darker, so the text reads.
    shade = ('<linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">'
             '<stop offset="0" stop-color="#0b0810" stop-opacity="0.75"/>'
             '<stop offset="0.55" stop-color="#0b0810" stop-opacity="0.4"/>'
             '<stop offset="1" stop-color="#0b0810" stop-opacity="0"/></linearGradient>')
    w, h = round(W * SCALE), round(H * SCALE)
    text = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
            f'<defs>{glow("candle", AMBER, 0.28)}{shade}{defs}</defs>'
            f'<g transform="scale({SCALE})">'
            f'<g id="room" transform="translate({-SHIFTS[name]} 0)">{body}</g>'
            f'<use href="#room" xlink:href="#room" x="{W}"/></g>'
            f'<rect width="270" height="52" fill="url(#shade)"/></svg>\n')
    (OUT / f"{name}-{VERSION}.svg").write_text(text)


def library(rng):
    body = [f'<rect width="{W}" height="{H}" fill="#120b10"/>']
    colors = ["#4a1f24", "#233040", "#2f3a22", "#4b3a1c", "#3a2440", "#1f3433", "#52301c"]
    for x0 in (150, 330, 510):
        body.append(f'<rect x="{x0}" y="4" width="160" height="{FLOOR - 4}" fill="#24150c"/>')
        for top in (7, 24, 41):
            x = x0 + 4
            while x < x0 + 152:
                w = rng.choice([4, 5, 5, 6, 7])
                h = rng.randint(11, 15)
                if rng.random() < 0.08:
                    # A leaning book.
                    body.append(f'<rect x="{x}" y="{top + 16 - h}" width="{w}" height="{h}" fill="{rng.choice(colors)}" transform="rotate(12 {x + w} {top + 16})"/>')
                    x += w + 3
                    continue
                body.append(f'<rect x="{x}" y="{top + 16 - h}" width="{w}" height="{h}" fill="{rng.choice(colors)}"/>')
                if rng.random() < 0.3:
                    body.append(f'<rect x="{x}" y="{top + 16 - h + 3}" width="{w}" height="1" fill="{GOLD}" opacity="0.6"/>')
                x += w + 0.6
            body.append(f'<rect x="{x0}" y="{top + 16}" width="160" height="2" fill="#3a2414"/>')
        body.append(f'<rect x="{x0}" y="4" width="160" height="{FLOOR - 4}" fill="none" stroke="#3a2414" stroke-width="2"/>')
    body.append(candle(320, 10))
    body.append(planks(FLOOR, "#1e1209", "#0e0806", rng))
    body.append(f'<rect x="200" y="{FLOOR + 3}" width="320" height="9" rx="1" fill="#3a1418" opacity="0.8"/>')
    body.append(f'<rect x="204" y="{FLOOR + 5}" width="312" height="5" fill="none" stroke="{GOLD}" stroke-width="0.7" opacity="0.6"/>')
    svg("library", "", "".join(body))


def attic(rng):
    defs = glow("moon", "#b8c4e0", 0.25)
    body = [f'<rect width="{W}" height="{H}" fill="#110d10"/>']
    # Sloped roof boards meeting the knee wall.
    for i in range(0, W + 200, 22):
        body.append(f'<path d="M{i} 0 L{i - 60} 30" stroke="#1c1418" stroke-width="10"/>')
    body.append(f'<rect y="30" width="{W}" height="{FLOOR - 30}" fill="#161013"/>')
    for x in range(0, W, 26):
        body.append(f'<rect x="{x}" y="30" width="1" height="{FLOOR - 30}" fill="#0c080a"/>')
    for x in (210, 380, 560):
        body.append(f'<path d="M{x} 0 L{x - 50} 30 L{x - 50} {FLOOR}" stroke="#2a1b12" stroke-width="6" fill="none"/>')
    # Round window with the moon.
    body.append('<circle cx="470" cy="28" r="30" fill="url(#moon)"/>')
    body.append('<circle cx="470" cy="28" r="15" fill="#1a2236" stroke="#3a2a1a" stroke-width="3"/>')
    body.append('<circle cx="474" cy="25" r="6" fill="#d8dcc8" opacity="0.85"/>')
    body.append('<path d="M455 28h30M470 13v30" stroke="#3a2a1a" stroke-width="2"/>')
    # Cobweb in the far corner.
    body.append(f'<g stroke="#a094ad" stroke-width="0.7" fill="none" opacity="0.4">'
                f'<path d="M{W} 0 L{W - 40} 0 M{W} 0 L{W} 36 M{W} 0 L{W - 30} 26 M{W} 12 Q{W - 10} 10 {W - 14} 0 M{W} 24 Q{W - 18} 20 {W - 26} 0"/></g>')
    # A trunk and a dust-sheeted chair.
    body.append(f'<rect x="300" y="{FLOOR - 13}" width="34" height="14" rx="2" fill="#2a1a10" stroke="{GOLD}" stroke-width="0.8"/>')
    body.append(f'<path d="M300 {FLOOR - 8}h34" stroke="{GOLD}" stroke-width="0.8"/>')
    body.append(f'<path d="M560 {FLOOR} q2 -26 18 -26 q16 0 18 26z" fill="#2a2630" opacity="0.9"/>')
    body.append(planks(FLOOR, "#191009", "#0b0705", rng, width=36))
    svg("attic", defs, "".join(body))


def cellar(rng):
    defs = glow("bulb", "#ffcf7a", 0.3)
    body = [f'<rect width="{W}" height="{H}" fill="#140f10"/>']
    for row, y in enumerate(range(0, FLOOR, 11)):
        off = 0 if row % 2 else -14
        for x in range(off, W, 28):
            shade = rng.choice(["#1e1718", "#1b1416", "#211a1a", "#191314"])
            body.append(f'<rect x="{x + 1}" y="{y + 1}" width="26" height="9" rx="2" fill="{shade}"/>')
    # Hanging bulb.
    body.append('<circle cx="400" cy="22" r="36" fill="url(#bulb)"/>')
    body.append('<path d="M400 0v14" stroke="#0a0606" stroke-width="1"/>')
    body.append('<circle cx="400" cy="17" r="3" fill="#ffd98f"/>')
    # Barrels.
    for x in (470, 512, 554):
        body.append(f'<rect x="{x}" y="{FLOOR - 24}" width="36" height="24" rx="6" fill="#2b190d"/>')
        for y in (FLOOR - 19, FLOOR - 6):
            body.append(f'<rect x="{x}" y="{y}" width="36" height="2" fill="#120c08"/>')
        body.append(f'<ellipse cx="{x + 18}" cy="{FLOOR - 12}" rx="4" ry="3" fill="#150d08"/>')
    # A wine rack.
    for i in range(5):
        for j in range(3):
            body.append(f'<circle cx="{220 + i * 9}" cy="{30 + j * 9}" r="3.2" fill="#0d0809" stroke="#2a1b12" stroke-width="1"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#1a1411"/>')
    for _ in range(40):
        body.append(f'<circle cx="{rng.randint(0, W)}" cy="{rng.randint(FLOOR + 2, H)}" r="{rng.choice([0.6, 0.9, 1.2])}" fill="#2a221c"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="1" fill="#0a0707"/>')
    svg("cellar", defs, "".join(body))


def ballroom(rng):
    # The hallway's damask and sconces, with tall windows and a chandelier.
    defs = ('<pattern id="damask" width="40" height="40" patternUnits="userSpaceOnUse">'
            '<rect width="40" height="40" fill="#140d1a"/>'
            '<path d="M20 6 C26 12 26 18 20 22 C14 18 14 12 20 6Z" fill="#1d1426"/>'
            '<circle cx="0" cy="30" r="3" fill="#1b1224"/><circle cx="40" cy="30" r="3" fill="#1b1224"/></pattern>'
            + glow("chandelier", AMBER, 0.32) + glow("moon", "#9fb0d8", 0.18))
    body = [f'<rect width="{W}" height="{H}" fill="url(#damask)"/>']
    for x in (250, 470):
        body.append(f'<rect x="{x - 24}" y="0" width="48" height="{FLOOR}" fill="url(#moon)"/>')
        body.append(f'<path d="M{x - 14} {FLOOR - 4} V16 a14 14 0 0 1 28 0 V{FLOOR - 4}z" fill="#141c30" stroke="{GOLD}" stroke-width="1.5"/>')
        body.append(f'<path d="M{x} 2 V{FLOOR - 4} M{x - 14} 28 H{x + 14}" stroke="{GOLD}" stroke-width="0.8" opacity="0.8"/>')
        body.append(f'<path d="M{x - 22} 0 q6 30 4 {FLOOR - 4} h6 q-2 -30 -4 {-(FLOOR - 4)}z" fill="#3a0f1c"/>')
        body.append(f'<path d="M{x + 22} 0 q-6 30 -4 {FLOOR - 4} h-6 q2 -30 4 {-(FLOOR - 4)}z" fill="#3a0f1c"/>')
    # Chandelier.
    body.append('<circle cx="360" cy="14" r="44" fill="url(#chandelier)"/>')
    body.append('<path d="M360 0v6 M342 12 q18 10 36 0" stroke="#a8843c" stroke-width="1.2" fill="none"/>')
    for x in (342, 351, 360, 369, 378):
        body.append(f'<rect x="{x - 1}" y="{7 if x in (342, 378) else 9}" width="2" height="4" fill="{BONE}"/>')
        body.append(f'<circle cx="{x}" cy="{6 if x in (342, 378) else 8}" r="1.3" fill="{AMBER}"/>')
    body.append(candle(150, 12))
    body.append(candle(580, 12))
    # Parquet with a gold rail, like the hallway's wainscot.
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#22140b"/>')
    for x in range(0, W, 14):
        for y in range(FLOOR + 1, H, 7):
            flip = ((x // 14) + (y // 7)) % 2
            body.append(f'<rect x="{x}" y="{y}" width="14" height="7" fill="{"#2a190d" if flip else "#1c1008"}"/>')
    body.append(f'<rect y="{FLOOR - 2}" width="{W}" height="2" fill="{GOLD}" opacity="0.8"/>')
    svg("ballroom", defs, "".join(body))


def kitchen(rng):
    defs = glow("hearth", "#ff7a2a", 0.35)
    body = [f'<rect width="{W}" height="{H}" fill="#141011"/>']
    for row, y in enumerate(range(18, FLOOR, 6)):
        off = 0 if row % 2 else -6
        for x in range(off, W, 12):
            body.append(f'<rect x="{x + 0.5}" y="{y + 0.5}" width="11" height="5" fill="{rng.choice(["#1f1a1a", "#1c1718", "#221c1b"])}"/>')
    body.append(f'<rect y="16" width="{W}" height="2" fill="#2a1b12"/>')
    # Hearth, moved left so a narrow row shows it.
    body.append('<g transform="translate(-90 0)">')
    body.append('<circle cx="520" cy="44" r="50" fill="url(#hearth)"/>')
    body.append(f'<path d="M480 {FLOOR} V20 h80 V{FLOOR} h-12 V34 a28 14 0 0 0 -56 0 V{FLOOR}z" fill="#2a2224"/>')
    body.append(f'<path d="M500 {FLOOR} q4 -14 10 -12 q2 -8 8 -10 q4 8 10 10 q6 0 8 12z" fill="#ff7a2a" opacity="0.85"/>')
    body.append(f'<path d="M508 {FLOOR} q4 -8 8 -8 q4 0 8 8z" fill="{AMBER}"/>')
    body.append(f'<path d="M512 26 v8 M512 34 q-8 2 -8 10 h16 q0 -8 -8 -10" stroke="#0e0a0a" stroke-width="1.5" fill="#0e0a0a"/>')
    body.append('</g>')
    # Pot rail.
    body.append('<path d="M170 6 H420" stroke="#3a2a1a" stroke-width="2"/>')
    for x, r in ((200, 8), (240, 6), (290, 9), (340, 7), (390, 5)):
        body.append(f'<path d="M{x} 6 v{6}" stroke="#3a2a1a" stroke-width="1"/>')
        body.append(f'<circle cx="{x}" cy="{12 + r}" r="{r}" fill="#2e1d14" stroke="#5a3a22" stroke-width="1"/>')
    # Table with a candle.
    body.append(f'<rect x="250" y="{FLOOR - 12}" width="120" height="3" fill="#3a2414"/>')
    body.append(f'<rect x="256" y="{FLOOR - 9}" width="3" height="9" fill="#2a1a10"/><rect x="361" y="{FLOOR - 9}" width="3" height="9" fill="#2a1a10"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#1a1414"/>')
    for x in range(0, W, 16):
        for y in range(FLOOR, H, 8):
            if ((x // 16) + (y // 8)) % 2:
                body.append(f'<rect x="{x}" y="{y}" width="16" height="8" fill="#221a19"/>')
    svg("kitchen", defs, "".join(body))


def crypt(rng):
    defs = glow("wisp", "#5dffa0", 0.22)
    body = [f'<rect width="{W}" height="{H}" fill="#0f0f12"/>']
    for row, y in enumerate(range(0, FLOOR, 14)):
        off = 0 if row % 2 else -22
        for x in range(off, W, 44):
            body.append(f'<rect x="{x + 1}" y="{y + 1}" width="42" height="12" fill="{rng.choice(["#17171b", "#1a1a1f", "#151519", "#1c1b20"])}"/>')
    # Burial niches with a green glow.
    for x in (210, 330, 450, 570):
        body.append(f'<circle cx="{x}" cy="30" r="26" fill="url(#wisp)"/>')
        body.append(f'<path d="M{x - 18} 46 V22 a18 14 0 0 1 36 0 V46z" fill="#08080a" stroke="#2a2a30" stroke-width="2"/>')
        body.append(f'<rect x="{x - 14}" y="38" width="28" height="8" rx="1" fill="#1e1d22"/>')
        body.append(f'<path d="M{x - 3} 26 h6 M{x} 23 v8" stroke="#5dffa0" stroke-width="0.8" opacity="0.5"/>')
    # Cracks and an urn.
    body.append('<path d="M280 0 l4 10 -3 8 5 9" stroke="#08080a" stroke-width="1" fill="none"/>')
    body.append('<path d="M520 4 l-3 9 4 6" stroke="#08080a" stroke-width="1" fill="none"/>')
    body.append(f'<path d="M388 {FLOOR} h12 l-2 -4 q4 -6 0 -12 h-8 q-4 6 0 12z" fill="#2a2a30"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#131317"/>')
    for x in range(0, W, 30):
        body.append(f'<rect x="{x + rng.randint(0, 6)}" y="{FLOOR}" width="1" height="{H - FLOOR}" fill="#08080a"/>')
    body.append(f'<rect y="{FLOOR + 7}" width="{W}" height="0.8" fill="#08080a"/>')
    body.append(f'<rect y="{FLOOR - 1}" width="{W}" height="1" fill="#2a2a30"/>')
    svg("crypt", defs, "".join(body))


def conservatory(rng):
    defs = glow("moon", "#a8c8e8", 0.22)
    body = [f'<rect width="{W}" height="{H}" fill="#0b111a"/>']
    body.append('<circle cx="430" cy="12" r="60" fill="url(#moon)"/>')
    body.append('<circle cx="430" cy="12" r="7" fill="#d8e0d8" opacity="0.8"/>')
    for _ in range(14):
        body.append(f'<circle cx="{rng.randint(140, W)}" cy="{rng.randint(2, 40)}" r="0.7" fill="#c8d4e8" opacity="{rng.choice([0.4, 0.6, 0.8])}"/>')
    # Iron-framed glass panes, arched at the top.
    for x in range(140, W, 40):
        body.append(f'<path d="M{x} {FLOOR} V14 a20 12 0 0 1 40 0 V{FLOOR}" stroke="#2b3238" stroke-width="1.8" fill="none"/>')
        body.append(f'<path d="M{x} 34 H{x + 40}" stroke="#2b3238" stroke-width="1"/>')
    # Ferns and palms.
    for x in (190, 300, 520, 600):
        h = rng.randint(20, 30)
        body.append(f'<path d="M{x - 8} {FLOOR} h16 l-2 -8 h-12z" fill="#3a2414"/>')
        for a in (-40, -20, 0, 20, 40):
            body.append(f'<path d="M{x} {FLOOR - 8} q{a * 0.4} {-h * 0.6} {a * 0.9} {-h + abs(a) * 0.2}" stroke="#1f3a26" stroke-width="3" fill="none" stroke-linecap="round"/>')
    body.append(f'<path d="M370 {FLOOR} q-4 -30 10 -44 M380 {FLOOR - 30} q-14 -4 -22 4 M380 {FLOOR - 30} q12 -6 22 0 M378 {FLOOR - 40} q-10 -10 -20 -6" stroke="#1a3322" stroke-width="2.5" fill="none" stroke-linecap="round"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#161a1c"/>')
    for x in range(0, W, 12):
        for y in range(FLOOR, H, 7):
            if ((x // 12) + (y // 7)) % 2:
                body.append(f'<rect x="{x}" y="{y}" width="12" height="7" fill="#1e2426"/>')
    body.append(f'<rect y="{FLOOR}" width="{W}" height="1" fill="#2b3238"/>')
    svg("conservatory", defs, "".join(body))


def study(rng):
    defs = glow("fire", "#ff8a3a", 0.32) + glow("lamp", "#9fd08a", 0.22)
    body = [f'<rect width="{W}" height="{H}" fill="#1a0f0a"/>']
    for x in range(0, W, 36):
        body.append(f'<rect x="{x + 3}" y="4" width="30" height="24" fill="#20130c" stroke="#120a06" stroke-width="1"/>')
        body.append(f'<rect x="{x + 3}" y="32" width="30" height="{FLOOR - 36}" fill="#20130c" stroke="#120a06" stroke-width="1"/>')
    body.append(f'<rect y="29" width="{W}" height="2" fill="#2e1c10"/>')
    # Fireplace and portrait, moved left so a narrow row shows them.
    body.append('<g transform="translate(-70 0)">')
    body.append('<circle cx="470" cy="46" r="44" fill="url(#fire)"/>')
    body.append(f'<path d="M436 {FLOOR} V24 h68 V{FLOOR} h-10 V36 h-48 V{FLOOR}z" fill="#2e2420"/>')
    body.append(f'<rect x="432" y="20" width="76" height="5" fill="#3a2e28"/>')
    body.append(f'<rect x="446" y="36" width="48" height="{FLOOR - 36}" fill="#0c0706"/>')
    body.append(f'<path d="M452 {FLOOR} q4 -12 9 -10 q3 -8 9 -10 q4 9 9 10 q5 2 7 10z" fill="#ff7a2a" opacity="0.85"/>')
    body.append(f'<path d="M460 {FLOOR} q4 -7 10 -7 q6 0 9 7z" fill="{AMBER}"/>')
    # A portrait over the mantel.
    body.append(f'<rect x="458" y="2" width="24" height="16" fill="#1a1210" stroke="{GOLD}" stroke-width="1.5"/>')
    body.append('<circle cx="470" cy="9" r="3" fill="#3a2a24"/><path d="M464 17 q6 -6 12 0" fill="#3a2a24"/>')
    body.append('</g>')
    # Desk with a green banker's lamp.
    body.append('<circle cx="270" cy="38" r="26" fill="url(#lamp)"/>')
    body.append(f'<rect x="220" y="{FLOOR - 14}" width="100" height="4" fill="#3a2414"/>')
    body.append(f'<rect x="226" y="{FLOOR - 10}" width="22" height="10" fill="#2a1a10"/><rect x="300" y="{FLOOR - 10}" width="14" height="10" fill="#2a1a10"/>')
    body.append(f'<path d="M262 {FLOOR - 14} v-8 M256 {FLOOR - 22} h16 l-3 -5 h-10z" stroke="#a8843c" stroke-width="1" fill="#2f5a34"/>')
    body.append(f'<rect x="282" y="{FLOOR - 17}" width="14" height="3" fill="{BONE}" opacity="0.7"/>')
    body.append(planks(FLOOR, "#1c1009", "#0c0604", rng, width=56))
    body.append(f'<rect x="140" y="{FLOOR + 3}" width="260" height="9" rx="1" fill="#2a1430" opacity="0.85"/>')
    svg("study", defs, "".join(body))


def laboratory(rng):
    # Stone walls, a pair of sparking coils, the slab, and a bench of glowing glassware.
    VOLT = "#a8d8ff"
    defs = (glow("volt", VOLT, 0.3) + glow("brew", "#7dff6a", 0.28) + glow("potion", "#c77dff", 0.24))
    body = [f'<rect width="{W}" height="{H}" fill="#0f1212"/>']
    for row, y in enumerate(range(0, FLOOR, 12)):
        off = 0 if row % 2 else -18
        for x in range(off, W, 36):
            body.append(f'<rect x="{x + 1}" y="{y + 1}" width="34" height="10" rx="1" fill="{rng.choice(["#161b1a", "#181d1c", "#141918", "#1a1f1d"])}"/>')
    # Copper pipes along the ceiling, with a dripping joint.
    body.append(f'<path d="M0 5 H{W}" stroke="#5a3a22" stroke-width="2.5"/>')
    body.append(f'<path d="M0 9 H{W}" stroke="#3e2818" stroke-width="1.5"/>')
    for x in (230, 380, 520):
        body.append(f'<rect x="{x - 2}" y="3" width="4" height="8" fill="#7a5030"/>')
    # Two coils with lightning jumping between them.
    body.append('<circle cx="290" cy="22" r="40" fill="url(#volt)"/>')
    for x in (250, 330):
        body.append(f'<path d="M{x - 9} {FLOOR} h18 l-2 -5 h-14z" fill="#2a2a30"/>')
        body.append(f'<path d="M{x - 5} {FLOOR - 5} L{x - 2} 22 h4 L{x + 5} {FLOOR - 5}z" fill="#3a2414"/>')
        for y in range(24, FLOOR - 6, 3):
            body.append(f'<path d="M{x - 3.5 + (y - 22) * 0.08} {y} h{7 - (y - 22) * 0.16}" stroke="#a8743c" stroke-width="1"/>')
        body.append(f'<ellipse cx="{x}" cy="19" rx="9" ry="3.5" fill="#6a6e78" stroke="#9aa0aa" stroke-width="0.8"/>')
    for wobble in (0, 1):
        pts = [(259, 19)]
        for i in range(1, 6):
            pts.append((259 + i * 10.4, 19 + rng.uniform(-6, 6)))
        pts.append((321, 19))
        d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        body.append(f'<path d="{d}" stroke="{VOLT if wobble else "#ffffff"}" stroke-width="{1.4 if wobble else 0.6}" fill="none" opacity="{0.7 if wobble else 0.95}"/>')
    body.append(f'<path d="M330 15 l-4 -5 3 -1 -5 -6" stroke="{VOLT}" stroke-width="0.8" fill="none" opacity="0.7"/>')
    # The big switch and a gauge panel on the wall.
    body.append('<rect x="200" y="18" width="18" height="24" rx="1" fill="#22262a" stroke="#3a3f46" stroke-width="1"/>')
    body.append('<path d="M209 34 L203 21" stroke="#9aa0aa" stroke-width="1.5"/><circle cx="203" cy="21" r="1.8" fill="#8a1c1c"/>')
    body.append('<rect x="205" y="33" width="8" height="3" fill="#3a3f46"/>')
    for x, a in ((356, -30), (372, 20)):
        body.append(f'<circle cx="{x}" cy="24" r="6" fill="#d8d0b8" stroke="#5a3a22" stroke-width="1.5"/>')
        body.append(f'<path d="M{x} 24 l{4 * math.sin(math.radians(a)):.2f} {-4 * math.cos(math.radians(a)):.2f}" stroke="#8a1c1c" stroke-width="0.9"/>')
    # The slab, something under a sheet, and a cable running to the coils.
    body.append(f'<path d="M330 {FLOOR - 2} q20 4 32 -10" stroke="#141414" stroke-width="1.5" fill="none"/>')
    body.append(f'<rect x="358" y="{FLOOR - 15}" width="60" height="3" fill="#3a3f46"/>')
    body.append(f'<rect x="362" y="{FLOOR - 12}" width="3" height="12" fill="#2a2e34"/><rect x="411" y="{FLOOR - 12}" width="3" height="12" fill="#2a2e34"/>')
    body.append(f'<path d="M360 {FLOOR - 15} q2 -7 10 -7 q4 -3 8 0 q14 -1 22 2 q8 0 14 2 l2 3z" fill="#c8c0b0" opacity="0.9"/>')
    body.append(f'<path d="M413 {FLOOR - 15} q2 -3 4 -4 M413 {FLOOR - 13} l4 -2" stroke="#4a6a4a" stroke-width="1.2" fill="none"/>')
    # The bench: flasks, a test-tube rack, coiled tubing.
    body.append('<circle cx="470" cy="38" r="26" fill="url(#brew)"/>')
    body.append('<circle cx="508" cy="38" r="20" fill="url(#potion)"/>')
    body.append(f'<rect x="440" y="{FLOOR - 14}" width="96" height="3" fill="#3a2414"/>')
    body.append(f'<rect x="444" y="{FLOOR - 11}" width="3" height="11" fill="#2a1a10"/><rect x="529" y="{FLOOR - 11}" width="3" height="11" fill="#2a1a10"/>')
    bench = FLOOR - 14
    body.append(f'<path d="M466 {bench - 18} h6 v6 a8 8 0 1 1 -6 0z" fill="#3fbf4a" fill-opacity="0.55" stroke="#9ad8a0" stroke-width="0.8"/>')
    body.append(f'<path d="M503 {bench - 16} h5 v5 l6 11 h-17 l6 -11z" fill="#9a4fd0" fill-opacity="0.55" stroke="#c8a8e0" stroke-width="0.8"/>')
    body.append(f'<rect x="520" y="{bench - 6}" width="12" height="6" fill="#2a1a10"/>')
    for i, c in enumerate(("#d8463a", "#3fbf4a", "#e8c04a")):
        body.append(f'<rect x="{521.5 + i * 3.6}" y="{bench - 11}" width="2" height="9" rx="1" fill="{c}" opacity="0.7"/>')
    for _ in range(6):
        body.append(f'<circle cx="{469 + rng.uniform(-3, 3):.1f}" cy="{bench - 20 - rng.uniform(0, 12):.1f}" r="{rng.choice([0.6, 0.9, 1.1])}" fill="#9ad8a0" opacity="0.6"/>')
    body.append(f'<path d="M472 {bench - 18} q8 -14 16 -6 q6 6 14 -2 q4 -4 8 0" stroke="#9aa0aa" stroke-width="0.8" fill="none" opacity="0.7"/>')
    body.append(f'<path d="M452 {bench} v-8 h6 v8" fill="#2a2e34"/><path d="M455 {bench - 8} v-4" stroke="#9aa0aa" stroke-width="0.8"/>')
    body.append(f'<path d="M455 {bench - 13} q-2 2 0 3 q2 -1 0 -3z" fill="#4aa8ff" opacity="0.8"/>')
    # Flagstones.
    body.append(f'<rect y="{FLOOR}" width="{W}" height="{H - FLOOR}" fill="#151918"/>')
    for x in range(0, W, 24):
        body.append(f'<rect x="{x + rng.randint(0, 5)}" y="{FLOOR}" width="1" height="{H - FLOOR}" fill="#0a0c0c"/>')
    body.append(f'<rect y="{FLOOR + 7}" width="{W}" height="0.8" fill="#0a0c0c"/>')
    body.append(f'<rect y="{FLOOR - 1}" width="{W}" height="1" fill="#2a302e"/>')
    svg("laboratory", defs, "".join(body))


def graveyard(rng):
    # Outdoors: a moonlit sky over a fence, tombstones, and fog along the ground.
    defs = ('<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="#070a14"/><stop offset="1" stop-color="#18203a"/></linearGradient>'
            + glow("moon", "#c8d4f0", 0.3) + glow("fog", "#b8c0d0", 0.22))
    body = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
    for _ in range(26):
        body.append(f'<circle cx="{rng.randint(0, W)}" cy="{rng.randint(2, 36)}" r="{rng.choice([0.5, 0.7, 0.9])}" fill="#d8e0f0" opacity="{rng.choice([0.4, 0.6, 0.9])}"/>')
    body.append('<circle cx="340" cy="18" r="46" fill="url(#moon)"/>')
    body.append('<circle cx="340" cy="18" r="11" fill="#e8e4d0"/>')
    body.append('<circle cx="336" cy="15" r="2.2" fill="#cfc9b0"/><circle cx="344" cy="22" r="1.6" fill="#cfc9b0"/><circle cx="343" cy="13" r="1" fill="#cfc9b0"/>')
    # Hills, a dead tree, and an iron fence.
    body.append(f'<path d="M0 {FLOOR - 14} Q80 {FLOOR - 26} 170 {FLOOR - 16} T360 {FLOOR - 18} T540 {FLOOR - 14} T{W} {FLOOR - 20} V{FLOOR} H0z" fill="#0e1320"/>')
    body.append(f'<path d="M252 {FLOOR} q2 -18 -1 -34 M251 {FLOOR - 22} q-8 -4 -12 -12 M250 {FLOOR - 30} q6 -6 14 -8 M262 {FLOOR - 38} q4 -2 6 -6 M242 {FLOOR - 33} q-4 -2 -5 -6" stroke="#06080e" stroke-width="2.2" fill="none" stroke-linecap="round"/>')
    body.append(f'<path d="M0 {FLOOR - 13} H{W} M0 {FLOOR - 4} H{W}" stroke="#05070c" stroke-width="1"/>')
    for x in range(2, W, 7):
        body.append(f'<path d="M{x} {FLOOR} V{FLOOR - 16} l-1.2 1.6 M{x} {FLOOR - 16} l1.2 1.6" stroke="#05070c" stroke-width="1" fill="none"/>')
    # Ground, then the stones.
    body.append(f'<rect y="{FLOOR - 2}" width="{W}" height="{H - FLOOR + 2}" fill="#101a14"/>')
    stone, edge = "#3a3d44", "#55596a"
    for x, kind in ((210, "round"), (290, "cross"), (368, "round"), (412, "obelisk"), (470, "slab"), (540, "cross"), (600, "round")):
        lean = rng.uniform(-7, 7)
        g = f'<g transform="rotate({lean:.1f} {x} {FLOOR})">'
        if kind == "round":
            h = rng.randint(14, 19)
            g += f'<path d="M{x - 7} {FLOOR} V{FLOOR - h + 7} a7 7 0 0 1 14 0 V{FLOOR}z" fill="{stone}" stroke="{edge}" stroke-width="0.8"/>'
            g += f'<path d="M{x - 3} {FLOOR - h + 8} h6 M{x - 3} {FLOOR - h + 11} h6 M{x - 2} {FLOOR - h + 14} h4" stroke="#24262c" stroke-width="0.8"/>'
        elif kind == "cross":
            g += f'<path d="M{x - 2} {FLOOR} V{FLOOR - 13} h-5 v-4 h5 v-5 h4 v5 h5 v4 h-5 V{FLOOR}z" fill="{stone}" stroke="{edge}" stroke-width="0.8"/>'
        elif kind == "obelisk":
            g += f'<path d="M{x - 5} {FLOOR} l1.5 -22 3.5 -4 3.5 4 1.5 22z" fill="{stone}" stroke="{edge}" stroke-width="0.8"/>'
        else:
            g += f'<path d="M{x - 9} {FLOOR} V{FLOOR - 11} q9 -4 18 0 V{FLOOR}z" fill="{stone}" stroke="{edge}" stroke-width="0.8"/>'
            g += f'<path d="M{x - 6} {FLOOR - 9} q6 -2 12 0" stroke="#5a7a4a" stroke-width="1.2" fill="none" opacity="0.6"/>'
        body.append(g + "</g>")
    # Grass tufts and dirt mounds in front of the stones.
    for x in (190, 282, 360, 462, 532, 592):
        body.append(f'<ellipse cx="{x + 18}" cy="{FLOOR + 1}" rx="12" ry="2" fill="#1a1510"/>')
    for _ in range(60):
        x = rng.randint(0, W)
        y = rng.randint(FLOOR, H)
        body.append(f'<path d="M{x} {y} l-1 -3 M{x} {y} l0 -3.5 M{x} {y} l1.2 -3" stroke="#1e3022" stroke-width="0.7"/>')
    # Fog drifting low, in front of everything.
    for _ in range(9):
        x = rng.randint(120, W)
        body.append(f'<ellipse cx="{x}" cy="{FLOOR - rng.randint(0, 6)}" rx="{rng.randint(50, 90)}" ry="{rng.randint(6, 10)}" fill="url(#fog)"/>')
    body.append(f'<rect y="{FLOOR - 6}" width="{W}" height="{H - FLOOR + 6}" fill="#b8c0d0" opacity="0.05"/>')
    svg("graveyard", defs, "".join(body))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # New rooms go on the end, so the others keep their seeds (and their art).
    for i, draw in enumerate([library, attic, cellar, ballroom, kitchen, crypt, conservatory, study, laboratory, graveyard]):
        draw(random.Random(1000 + i))
    print(f"Wrote {len(list(OUT.glob(f'*-{VERSION}.svg')))} backdrops to {OUT}")


if __name__ == "__main__":
    main()
