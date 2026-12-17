# 도시 맵 '앞 화면'(캐릭터 위에 그려지는 그림) 만들기
#   python3 scripts/city-foreground.py zep/maps/city-100-source.png zep/maps/city-100.txt zep/maps/city-100-background.jpg zep/maps/city-100-foreground.png
# 규칙
#  - 사람이 걷는 바닥(도로, 보도, 잔디, 길)은 투명 → 캐릭터가 보여요
#  - 건물, 나무, 가로등, 컨테이너 같은 물체는 앞 화면 → 그 뒤로 지나가면 가려져요
#  - 단, 물체의 '아랫부분 1칸'(바로 앞 바닥에서 1.2칸 이내)은 뒤 화면에 남겨요.
#    캐릭터는 2칸 높이라 바로 앞에 서면 머리가 물체 아랫부분에 겹치는데, 그때 머리가 가려지면 어색해서요.
import sys
import numpy as np
from PIL import Image

src, maskf, bgf, dst = sys.argv[1:5]
N = 100
im = Image.open(src).convert("RGB")
W = im.size[0]
T = W / N  # 원본에서 한 칸 크기(px)
a = np.asarray(im).astype(np.float32)

GROUND = np.array([[98, 100, 103], [102, 104, 107], [156, 151, 136], [169, 165, 152], [110, 153, 74], [203, 172, 111], [159, 108, 86]], np.float32)
INDUSTRIAL = np.array([[133, 132, 119]], np.float32)
OTHER = np.array([[77, 53, 41], [51, 71, 76], [85, 82, 77], [62, 108, 55], [99, 122, 136], [126, 86, 68]], np.float32)
ALL = np.vstack([GROUND, INDUSTRIAL, OTHER])
lab = np.zeros(a.shape[:2], np.int16)
dmin = np.zeros(a.shape[:2], np.float32)
for y0 in range(0, W, 200):
    blk = a[y0:y0 + 200]
    d = ((blk[:, :, None, :] - ALL[None, None]) ** 2).sum(-1)
    lab[y0:y0 + 200] = d.argmin(-1)
    dmin[y0:y0 + 200] = np.sqrt(d.min(-1))
yy, xx = np.mgrid[0:W, 0:W]
near = dmin <= 30
ground = (lab < len(GROUND)) & near
ground |= (lab == len(GROUND)) & near & (xx >= 0.55 * W) & (yy >= 0.66 * W)
mx, mn = a.max(2), a.min(2)
ground |= (mn > 185) & ((mx - mn) < 30)  # 흰 차선, 횡단보도

rows = [l.rstrip("\n") for l in open(maskf, encoding="utf8") if l.strip() and not l.startswith("//")]
tile_block = np.array([[c == "#" for c in r] for r in rows])
ty = np.minimum((yy / T).astype(int), N - 1)
tx = np.minimum((xx / T).astype(int), N - 1)
blocked_px = tile_block[ty, tx]


def shift_or(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out |= np.roll(np.roll(m, dy, 0), dx, 1)
    return out


def shift_and(m, r):
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out &= np.roll(np.roll(m, dy, 0), dx, 1)
    return out


obj = ~ground
# 1px짜리 선(보도블록 줄, 금)은 빼요
obj = shift_or(shift_and(obj, 1), 1)
# 막힌 칸 안의 지붕 구멍은 메워요
filled = shift_and(shift_or(obj, 4), 4)
obj = obj | (filled & blocked_px)

# 작은 점(30px 미만)은 빼요
lbl = np.zeros(obj.shape, np.int32)
sizes = [0]
ys, xs = np.nonzero(obj)
for sy, sx in zip(ys, xs):
    if lbl[sy, sx]:
        continue
    k = len(sizes)
    stack = [(sy, sx)]
    lbl[sy, sx] = k
    n = 0
    while stack:
        cy, cx = stack.pop()
        n += 1
        for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
            if 0 <= ny < W and 0 <= nx < W and obj[ny, nx] and not lbl[ny, nx]:
                lbl[ny, nx] = k
                stack.append((ny, nx))
    sizes.append(n)
sizes = np.array(sizes)
obj &= sizes[lbl] >= 30

# 가로등, 신호등: 색이 도로와 비슷해서 자동으로 못 잡아요. 눈으로 찾은 영역(칸 좌표 x0, y0, x1, y1)을 적어 두고
# 그 안에서 주변 바닥색과 다른 픽셀(기둥, 팔, 등)만 물체로 더해요.
LAMPS = [
    (3.4, 9.5, 4.5, 15.4), (21.4, 9.4, 22.8, 15.4), (9.0, 23.6, 9.9, 28.6), (28.85, 30.8, 29.7, 33.7),
    (29.3, 36.2, 30.8, 39.3), (32.7, 35.0, 34.4, 38.3), (34.2, 44.9, 34.9, 47.5),
    (57.1, 25.4, 59.0, 28.7), (87.9, 25.3, 89.7, 28.5), (90.7, 25.3, 92.6, 28.6), (73.2, 30.8, 74.1, 33.4),
    (50.7, 31.5, 52.5, 34.2), (68.9, 37.0, 70.0, 39.9), (68.45, 44.5, 70.8, 47.9), (73.7, 45.2, 74.4, 47.9),
    (16.5, 50.0, 16.95, 53.3), (32.5, 50.5, 34.4, 54.5), (32.7, 58.6, 34.4, 62.0), (47.1, 59.4, 48.7, 62.8),
    (29.1, 64.4, 29.6, 67.6), (33.5, 65.8, 33.95, 68.5), (37.2, 65.8, 37.65, 68.5), (33.45, 68.8, 33.95, 71.0),
    (36.85, 68.4, 37.35, 71.0), (47.25, 67.6, 47.65, 70.3), (24.1, 76.7, 24.5, 79.1), (31.8, 74.9, 32.25, 77.3),
    (38.4, 74.8, 38.85, 77.3), (44.3, 76.5, 44.75, 79.4), (33.4, 82.3, 33.85, 84.9), (36.55, 82.3, 37.0, 84.9),
    (47.1, 90.1, 47.9, 93.0), (72.1, 50.6, 74.1, 53.6), (73.7, 60.2, 74.15, 62.9), (68.8, 59.9, 70.0, 62.8),
    (50.9, 59.4, 52.7, 62.7), (82.9, 50.2, 83.3, 52.9), (92.85, 59.3, 93.2, 62.6), (51.0, 80.9, 52.5, 83.9),
    (50.8, 90.0, 52.4, 92.9), (52.3, 67.5, 52.7, 70.2),
]
lamp_px = np.zeros_like(obj)
for lx0, ly0, lx1, ly1 in LAMPS:
    x0, x1, y0, y1 = int(lx0 * T), int(np.ceil(lx1 * T)), int(ly0 * T), int(np.ceil(ly1 * T))
    box = a[y0:y1, x0:x1]
    # 가는 기둥은 주변(21px 중간값)과 비교해서 찾아요. 바닥은 넓게 고르니까 중간값과 같고, 기둥만 튀어요.
    pad = 12
    big = a[y0 - pad:y1 + pad, x0 - pad:x1 + pad]
    win = np.lib.stride_tricks.sliding_window_view(big, (21, 21), axis=(0, 1))
    med = np.median(win.reshape(win.shape[0], win.shape[1], 3, -1), -1)[pad - 10:pad - 10 + (y1 - y0), pad - 10:pad - 10 + (x1 - x0)]
    diff = np.abs(box - med).max(-1) > 20
    # 도로와 보도 경계(턱)는 빼요: 같은 줄 왼쪽/오른쪽 바닥색 중 하나와 비슷하면 바닥이에요
    refL = np.median(a[y0:y1, x0 - 12:x0 - 1], 1)[:, None]
    refR = np.median(a[y0:y1, x1 + 1:x1 + 12], 1)[:, None]
    dL = np.abs(box - refL).max(-1)
    dR = np.abs(box - refR).max(-1)
    diff &= (dL > 12) & (dR > 12)
    # 바닥 팔레트 색과 아주 가까운 픽셀(보도, 도로 그 자체)도 빼요
    diff &= ~((lab[y0:y1, x0:x1] < len(GROUND)) & (dmin[y0:y1, x0:x1] <= 20))
    bmn, bmx = box.min(2), box.max(2)
    diff &= ~((bmn > 185) & ((bmx - bmn) < 30))
    lamp_px[y0:y1, x0:x1] |= diff
lamp_px = shift_and(shift_or(lamp_px, 1), 1)  # 기둥 안 작은 틈 메우기
obj |= lamp_px

# 캐릭터가 설 수 있는 바닥 (걸을 수 있는 칸의 바닥 픽셀)
stand = ~obj & ~blocked_px
# 바로 아래 B px 안에 설 수 있는 바닥이 있으면 '물체 아랫부분' → 뒤 화면에 남김
B = int(round(1.2 * T))
front = np.zeros_like(obj)
below = np.zeros_like(obj)
for k in range(1, B + 1):
    below[:-k] |= stand[k:]
front = obj & below
fg = obj & ~front
# 걸을 수 있는 칸에서는 가로등만 앞 화면 (바닥 무늬, 빛 번짐 같은 게 캐릭터를 덮지 않게)
fg &= blocked_px | lamp_px

# 3200px 배경과 같은 크기로
bg = Image.open(bgf).convert("RGB")
S = bg.size[0]
m = Image.fromarray((fg * 255).astype(np.uint8)).resize((S, S), Image.NEAREST)
rgba = np.dstack([np.asarray(bg), np.asarray(m)])
rgba[rgba[..., 3] == 0, :3] = 0
Image.fromarray(rgba, "RGBA").save(dst, optimize=True)
print("앞 화면 픽셀 %.1f%%, 아랫부분(뒤에 남김) %.1f%%" % (fg.mean() * 100, front.mean() * 100))
