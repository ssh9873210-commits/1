# 도시 맵(100x100) 벽 초안 만들기: 배경 그림의 색과 무늬로 '걸을 수 있는 칸'을 찾아요.
#   python3 scripts/city-mask.py <맵 그림> zep/maps/city-100.txt
# 필요: numpy, Pillow. 결과 텍스트는 직접 고쳐도 돼요 (기호 설명은 파일 맨 위 주석 참고).
import sys
import numpy as np
from PIL import Image

N = 100
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB").resize((N * 10, N * 10), Image.LANCZOS)
a = np.asarray(im).astype(float)

# 걸을 수 있는 바닥 색 (그림에서 뽑은 대표 색)
GROUND = np.array([
    [98, 100, 103], [102, 104, 107],  # 아스팔트
    [156, 151, 136], [169, 165, 152],  # 보도, 광장
    [110, 153, 74],                    # 잔디
    [203, 172, 111],                   # 모래길
    [159, 108, 86],                    # 벽돌길
])
INDUSTRIAL = np.array([[133, 132, 119]])  # 공업지역 바닥 (다른 곳에서는 지붕 색)
OTHER = np.array([[77, 53, 41], [51, 71, 76], [85, 82, 77], [62, 108, 55], [99, 122, 136], [126, 86, 68]])
ALL = np.vstack([GROUND, INDUSTRIAL, OTHER])
d = ((a.reshape(-1, 1, 3) - ALL[None]) ** 2).sum(-1)
lab = d.argmin(1).reshape(N * 10, N * 10)
near = np.sqrt(d.min(1)).reshape(N * 10, N * 10) <= 30
walk = (lab < len(GROUND)) & near
yy, xx = np.mgrid[0:N * 10, 0:N * 10]
walk |= (lab == len(GROUND)) & near & (xx >= 550) & (yy >= 660)
mx, mn = a.max(2), a.min(2)
walk |= (mn > 185) & ((mx - mn) < 30)  # 횡단보도 흰 줄
tile = walk.reshape(N, 10, N, 10).mean((1, 3)) >= 0.55


def comps(m):
    seen = np.zeros(m.shape, bool)
    out = []
    for y in range(N):
        for x in range(N):
            if m[y, x] and not seen[y, x]:
                st, cells = [(y, x)], []
                seen[y, x] = True
                while st:
                    cy, cx = st.pop()
                    cells.append((cy, cx))
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < N and 0 <= nx < N and m[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            st.append((ny, nx))
                out.append(cells)
    return out


# 1~2칸짜리 작은 물체(가로등, 벤치)는 지나갈 수 있게
for cells in comps(~tile):
    if len(cells) <= 2:
        for y, x in cells:
            tile[y, x] = True

# 손으로 고친 부분 (x1, y1, x2, y2 포함)
BLOCK = [
    (22, 31, 28, 33),  # 상가 지붕
    (53, 67, 59, 71), (60, 66, 68, 68), (90, 77, 98, 83), (54, 57, 59, 61),  # 공업지역 평지붕
]
for x1, y1, x2, y2 in BLOCK:
    tile[y1:y2 + 1, x1:x2 + 1] = False

grid = [["." if tile[y, x] else "#" for x in range(N)] for y in range(N)]


def rect(ch, x1, y1, x2, y2, only_walk=True):
    for y in range(y1, y2 + 1):
        for x in range(x1, x2 + 1):
            if not only_walk or grid[y][x] != "#":
                grid[y][x] = ch


# 감옥: 울타리(벽) + 안쪽
rect("#", 43, 42, 56, 43, False)
rect("#", 43, 51, 56, 53, False)
rect("#", 43, 42, 43, 53, False)
rect("#", 56, 42, 56, 53, False)
rect("J", 44, 44, 55, 50, False)
# 구출 발판 (감옥 위·아래 광장)
rect("R", 49, 40, 50, 40, False)
rect("R", 49, 55, 50, 55, False)
rect("P", 4, 17, 20, 24)    # 경찰출발: 경찰서 앞 주차장
rect("L", 25, 68, 45, 83)   # 대기실: 공원
for r in [(3, 60, 22, 95), (56, 68, 95, 95), (62, 2, 95, 23)]:
    rect("T", *r)           # 도둑출발: 주택가, 공업지역, 오른쪽 위 상가

# 통행금지 길목: 횡단보도 자리에서 도로+보도를 가로지르는 한 줄 (h = 가로줄, v = 세로줄)
SEEDS = [
    (8, 30, "v"), (11, 34, "h"), (31, 34, "h"), (46, 30, "v"), (53, 30, "v"), (59, 28, "h"),
    (71, 34, "h"), (74, 30, "v"), (11, 47, "h"), (15, 50, "v"), (28, 50, "v"), (31, 53, "h"),
    (35, 50, "v"), (68, 50, "v"), (71, 47, "h"), (75, 50, "v"), (71, 53, "h"), (46, 65, "v"),
    (53, 65, "v"), (68, 65, "v"), (75, 65, "v"), (49, 67, "h"), (49, 88, "h"),
]
gates = 0
for sx, sy, o in SEEDS:
    if grid[sy][sx] == "#":
        continue
    dx, dy = (1, 0) if o == "h" else (0, 1)
    line = [(sx, sy)]
    for sgn in (1, -1):
        x, y = sx + dx * sgn, sy + dy * sgn
        while 0 <= x < N and 0 <= y < N and grid[y][x] != "#" and len(line) < 14:
            line.append((x, y))
            x, y = x + dx * sgn, y + dy * sgn
    if len(line) > 13 or any(grid[y][x] in "JRP" for x, y in line):
        print("길목 건너뜀 (너무 넓거나 특수 칸):", sx, sy, o, len(line))
        continue
    for x, y in line:
        grid[y][x] = "C"
    gates += 1

# 큰 길과 이어지지 않은 빈칸(지붕 위 등)은 막아요
m = np.array([[c != "#" for c in row] for row in grid])
cs = sorted(comps(m), key=len, reverse=True)
for cells in cs[1:]:
    if any(grid[y][x] == "J" for y, x in cells):
        continue  # 감옥 안은 울타리로 막혀 있는 게 맞아요
    for y, x in cells:
        grid[y][x] = "#"

head = """// 도시 맵 100x100 벽/영역 (scripts/city-mask.py가 만든 초안, 직접 고쳐도 돼요)
// 한 글자 = 한 칸. # 통과 불가, . 길, J 감옥 안, R 구출 발판, P 경찰출발, T 도둑출발, L 대기실, C 통행금지 길목
// 같은 줄에서 이어진 C 묶음 하나가 길목 하나예요.
"""
open(dst, "w").write(head + "\n".join("".join(r) for r in grid) + "\n")
print("걸을 수 있는 칸 %.1f%%, 길목 %d곳, 떨어진 빈칸 %d묶음 막음" % (m.mean() * 100, gates, len(cs) - 1))
