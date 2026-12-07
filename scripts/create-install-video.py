#!/usr/bin/env python3
"""Fabrique une vidéo MP4 muette et sous-titrée : Android, Mac, Windows.
Les écrans sont des illustrations pédagogiques, et non des captures réelles.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import subprocess

W, H, FPS = 960, 540, 10
OUTPUT = Path("assets/videos/tuto-cayenne-android-mac-windows.mp4")
BACKGROUND, WINE, GOLD = "#f4f0ec", "#60243a", "#d9b677"
INK, MUTED = "#322a30", "#6b6369"
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

SCENES = [
    ("Bienvenue", "Installer la Cayenne", "Android • Mac • Windows", "intro", 25),
    ("Android", "1. Ouvrir Chrome", "Afficher le portail Cayenne de Paris", "android", 34),
    ("Android", "2. Appuyer sur ⋮", "Choisir Installer ou Créer un raccourci", "android-menu", 40),
    ("Android", "3. Confirmer", "Installer ou Ajouter à l’écran d’accueil", "android-icon", 35),
    ("Mac", "1. Ouvrir Safari", "Afficher le portail Cayenne de Paris", "mac", 34),
    ("Mac", "2. Choisir Ajouter au Dock", "Fichier → Ajouter au Dock", "mac-menu", 38),
    ("Mac", "3. Cliquer sur Ajouter", "Retrouver l’icône dans le Dock", "mac-icon", 35),
    ("Windows", "1. Ouvrir Edge", "Afficher le portail Cayenne de Paris", "windows", 34),
    ("Windows", "2. Ouvrir le menu ⋯", "Autres outils → Applications → Installer", "windows-menu", 43),
    ("Windows", "3. Épingler l’application", "Barre des tâches ou raccourci Bureau", "windows-icon", 34),
    ("Cayenne Paris", "C’est terminé !", "Les mêmes outils sur chaque appareil", "end", 28),
]
TOTAL = sum(scene[4] for scene in SCENES)


def font(sz, bold=False):
    return ImageFont.truetype(FB if bold else F, sz)

def text(draw, at, value, sz=18, color=INK, bold=False, anchor=None):
    draw.text(at, value, font=font(sz, bold), fill=color, anchor=anchor)

def rounded(draw, box, fill, radius=12, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def emblem(draw, x, y, size=48):
    rounded(draw, (x, y, x + size, y + size), "#fffaf4", 12, outline="#e1cbc7", width=2)
    text(draw, (x + size / 2, y + size / 2), "UC", int(size * 0.39), WINE, True, "mm")

def browser(draw, kind, current):
    mobile = kind.startswith("android")
    x, y, w, h = (81, 118, 250, 342) if mobile else (55, 125, 395, 307)
    rounded(draw, (x + 5, y + 7, x + w + 5, y + h + 7), "#e8dfe3", 19)
    rounded(draw, (x, y, x + w, y + h), "#ffffff", 19, outline="#d0c3c6", width=2)
    if mobile:
        rounded(draw, (x + 8, y + 22, x + w - 8, y + 60), "#f3eef0", 10)
        text(draw, (x + 23, y + 41), "Chrome", 13, MUTED, True, "lm")
        text(draw, (x + w - 27, y + 40), "⋮", 22, WINE, True, "mm")
        top = y + 82
    else:
        rounded(draw, (x + 2, y + 1, x + w - 2, y + 42), "#f3eef0", 18)
        draw.rectangle((x + 2, y + 23, x + w - 2, y + 43), fill="#f3eef0")
        for i, col in enumerate(["#cf8794", "#e7bb72", "#80b69b"]):
            draw.ellipse((x + 16 + i * 19, y + 16, x + 24 + i * 19, y + 24), fill=col)
        rounded(draw, (x + 104, y + 9, x + w - 20, y + 34), "#ffffff", 8)
        text(draw, (x + 117, y + 21), "cayenne-paris", 13, MUTED, False, "lm")
        top = y + 60
    rounded(draw, (x + 15, top, x + w - 15, top + 110), WINE, 12)
    emblem(draw, x + w / 2 - 25, top + 13, 50)
    text(draw, (x + w / 2, top + 81), "Cayenne de Paris", 16, "#ffffff", True, "mm")
    text(draw, (x + w / 2, top + 101), "Accueil des applications", 10, "#edd9df", False, "mm")
    for idx, label in enumerate(["Espace membre", "Espace bureau"]):
        yy = top + 128 + idx * 47
        rounded(draw, (x + 17, yy, x + w - 17, yy + 34), "#f8f2f4", 9)
        text(draw, (x + 28, yy + 17), label, 13, WINE, True, "lm")
    if kind.endswith("-menu"):
        menu = {
            "android-menu": ["Nouvel onglet", "Historique", "Installer", "Créer un raccourci"],
            "mac-menu": ["Fichier", "Partager", "Ajouter au Dock", "Préférences"],
            "windows-menu": ["Paramètres", "Autres outils", "Applications", "Installer le site"],
        }[kind]
        mx, my, mw = (x + 38, y + 39, w - 58) if mobile else (x + 110, y + 42, w - 120)
        rounded(draw, (mx, my, mx + mw, my + 174), "#ffffff", 9, outline="#cac0c3", width=2)
        for i, label in enumerate(menu):
            yy = my + 22 + i * 41
            selected = i >= 2
            if selected:
                rounded(draw, (mx + 5, yy - 15, mx + mw - 5, yy + 20), "#fff3de", 6, outline=GOLD, width=2)
            text(draw, (mx + 15, yy), label, 12 if mobile else 14, WINE if selected else INK, selected, "lm")
    if kind.endswith("-icon"):
        rect = (x + 46, y + h - 110, x + w - 38, y + h - 24)
        rounded(draw, rect, "#fff3de", 13, outline=GOLD, width=3)
        emblem(draw, x + w / 2 - 28, y + h - 100, 54)
        text(draw, (x + w / 2, y + h - 34), "Cayenne Paris", 12, WINE, True, "mm")

def draw_frame(scene, absolute, frame_in_scene, index):
    name, title, caption, kind, length = scene
    image = Image.new("RGB", (W, H), BACKGROUND)
    d = ImageDraw.Draw(image)
    rounded(d, (32, 27, 928, 508), "#ffffff", 24, outline="#e6dfe0")
    d.rectangle((32, 27, 928, 102), fill=WINE)
    emblem(d, 52, 43, 42)
    text(d, (109, 52), "UNION COMPAGNONNIQUE", 10, "#eac9aa", True)
    text(d, (109, 72), "Cayenne de Paris", 19, "#ffffff", True)
    text(d, (903, 68), name.upper(), 13, "#eac9aa", True, "rm")
    if kind in ["intro", "end"]:
        emblem(d, 117, 180, 119)
        text(d, (283, 207), title, 36, WINE, True)
        text(d, (283, 268), caption, 23, INK)
        text(d, (284, 327), "Un seul portail, tous vos outils", 17, MUTED)
        text(d, (284, 374), "Démonstration illustrée · Sans connexion requise", 12, MUTED)
    else:
        browser(d, kind, frame_in_scene)
        text(d, (485, 159), name.upper(), 14, WINE, True)
        words = title.split()
        if len(title) > 24:
            midpoint = len(words) // 2
            t1, t2 = " ".join(words[:midpoint]), " ".join(words[midpoint:])
            text(d, (485, 196), t1, 25, INK, True)
            text(d, (485, 231), t2, 25, INK, True)
            yy = 304
        else:
            text(d, (485, 201), title, 25, INK, True)
            yy = 283
        # Sous-titre sur deux lignes si nécessaire
        words, lines, line = caption.split(), [], ""
        for word in words:
            candidate = (line + " " + word).strip()
            if d.textbbox((0, 0), candidate, font=font(17))[2] > 420 and line:
                lines.append(line)
                line = word
            else:
                line = candidate
        if line: lines.append(line)
        for j, textline in enumerate(lines):
            text(d, (485, yy + j * 28), textline, 17, WINE, j == 0)
        rounded(d, (485, 402, 898, 446), "#f9efe2", 10)
        text(d, (500, 424), "Les menus peuvent varier selon la version.", 12, "#795b32", False, "lm")
    rounded(d, (57, 480, 903, 486), "#eae0e3", 3)
    rounded(d, (57, 480, 57 + 846 * min(1, absolute / TOTAL), 486), GOLD, 3)
    text(d, (897, 465), str(index + 1).zfill(2) + "/" + str(len(SCENES)).zfill(2), 11, MUTED, True, "rm")
    return image

def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", str(W) + "x" + str(H),
               "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264",
               "-preset", "veryfast", "-crf", "25", "-pix_fmt", "yuv420p",
               "-movflags", "+faststart", str(OUTPUT)]
    proc = subprocess.Popen(command, stdin=subprocess.PIPE)
    counter = 0
    for idx, scene in enumerate(SCENES):
        for frame in range(scene[4]):
            proc.stdin.write(draw_frame(scene, counter, frame, idx).tobytes())
            counter += 1
    proc.stdin.close()
    if proc.wait(): raise SystemExit("La création vidéo a échoué.")
    if OUTPUT.stat().st_size < 20000: raise SystemExit("Vidéo MP4 trop petite.")
    print("Vidéo créée :", OUTPUT, counter / FPS, "secondes")

if __name__ == "__main__":
    main()
