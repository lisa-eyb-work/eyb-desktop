#!/usr/bin/env python3
"""Draw the tray icon: a sun over two water lines.

macOS gets a template image: black with alpha, which the system tints for a light
or dark menu bar.
  assets/trayTemplate.png     18x18  (1x)
  assets/trayTemplate@2x.png  36x36  (2x)

Windows has no template images. A black glyph on the default dark taskbar is
invisible, so Windows gets the same drawing in colour (amber sun, teal water) as a
multi-size .ico, which is what the notification area asks for:
  assets/tray-win.ico  16, 20, 24, 32, 48 px

Run: python3 scripts/make-tray-icon.py
"""
import math, struct, zlib, os

def coverage(x, y, size):
    """1 inside the artwork, 0 outside, sampled in 1x units."""
    s = size / 18.0                     # scale of the drawing
    cx, cy, r = 9.0, 6.2, 3.6           # sun disc
    d = math.hypot(x - cx, y - cy)
    if d <= r:
        return 1.0
    # two water lines: a sine with a period of 18px, 1.7px thick
    for base, amp in ((12.6, 1.05), (15.9, 1.05)):
        ly = base + amp * math.sin((x / 18.0) * 2 * math.pi)
        if abs(y - ly) <= 0.85:
            return 1.0
    return 0.0

SUN = (226, 163, 60)       # the amber the settings window uses for the sun
WATER = (53, 214, 184)      # the teal it uses for everything else

def in_sun(x, y, size):
    s = size / 18.0
    return math.hypot(x - 9.0, y - 6.2) <= 3.6

def render(size, supersample=4, color=None):
    rows = []
    for py in range(size):
        row = bytearray([0])            # filter type 0
        for px in range(size):
            acc = 0.0
            sun = 0.0
            for sy in range(supersample):
                for sx in range(supersample):
                    x = (px + (sx + 0.5) / supersample) * 18.0 / size
                    y = (py + (sy + 0.5) / supersample) * 18.0 / size
                    c = coverage(x, y, size)
                    acc += c
                    if c and in_sun(x, y, size):
                        sun += c
            n = supersample * supersample
            a = int(round(255 * acc / n))
            if color is None:
                row += bytes((0, 0, 0, a))
            else:
                # Blend sun and water by how much of the sample was the disc.
                w = (sun / acc) if acc else 0.0
                r = int(round(SUN[0] * w + WATER[0] * (1 - w)))
                g = int(round(SUN[1] * w + WATER[1] * (1 - w)))
                b = int(round(SUN[2] * w + WATER[2] * (1 - w)))
                row += bytes((r, g, b, a))
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

def write_ico(path, sizes):
    """An .ico holding PNG images: the form Windows Vista and later accept, and the
    one that keeps every size sharp instead of letting Windows rescale one."""
    images = [(n, render(n, color=True)) for n in sizes]
    header = struct.pack('<HHH', 0, 1, len(images))
    offset = 6 + 16 * len(images)
    entries, blobs = b'', b''
    for n, png in images:
        entries += struct.pack('<BBBBHHII', n if n < 256 else 0, n if n < 256 else 0, 0, 0, 1, 32, len(png), offset)
        blobs += png
        offset += len(png)
    open(path, 'wb').write(header + entries + blobs)

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for size, name in ((18, 'trayTemplate.png'), (36, 'trayTemplate@2x.png')):
    path = os.path.join(here, 'assets', name)
    open(path, 'wb').write(render(size))
    print('wrote', path, size, 'x', size)
ico = os.path.join(here, 'assets', 'tray-win.ico')
write_ico(ico, (16, 20, 24, 32, 48))
print('wrote', ico, '16 20 24 32 48')
