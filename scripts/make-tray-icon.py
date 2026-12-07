#!/usr/bin/env python3
"""Draw the menu bar icon: a sun over two water lines, as a macOS template image.

Template images are black with alpha; macOS tints them for light and dark menu
bars. Two sizes are written so the item stays sharp on Retina displays:
  assets/trayTemplate.png     18x18  (1x)
  assets/trayTemplate@2x.png  36x36  (2x)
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

def render(size, supersample=4):
    rows = []
    for py in range(size):
        row = bytearray([0])            # filter type 0
        for px in range(size):
            acc = 0.0
            for sy in range(supersample):
                for sx in range(supersample):
                    x = (px + (sx + 0.5) / supersample) * 18.0 / size
                    y = (py + (sy + 0.5) / supersample) * 18.0 / size
                    acc += coverage(x, y, size)
            a = int(round(255 * acc / (supersample * supersample)))
            row += bytes((0, 0, 0, a))
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for size, name in ((18, 'trayTemplate.png'), (36, 'trayTemplate@2x.png')):
    path = os.path.join(here, 'assets', name)
    open(path, 'wb').write(render(size))
    print('wrote', path, size, 'x', size)
