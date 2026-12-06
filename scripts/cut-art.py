# Нарезка картинок прямо из мудборда (docs/design/moodboard.png) — без перерисовки.
# Фон бумаги вокруг персонажей и иконок делается прозрачным заливкой от краёв.
import sys
from collections import deque
from PIL import Image

SRC = 'docs/design/moodboard.png'
OUT = 'public/art/'
im = Image.open(SRC).convert('RGB')

CUT = {  # name: (x0, y0, x1, y1, transparent_bg)
  # персонажи
  'char-boy1': (40, 70, 150, 325, True), 'char-girl1': (148, 85, 248, 325, True),
  'char-boy2': (266, 68, 364, 325, True), 'char-girl2': (366, 66, 462, 325, True),
  # лица и эмоции
  'face-smile': (498, 92, 602, 184, True), 'face-happy': (603, 92, 704, 184, True),
  'face-surprised': (498, 222, 602, 340, True), 'face-angry': (603, 222, 704, 334, True),
  # локации
  'loc-map': (748, 68, 1060, 237, False), 'loc-house': (1075, 66, 1358, 234, False),
  'loc-school': (748, 251, 960, 402, False), 'loc-shop': (975, 251, 1168, 402, False), 'loc-park': (1183, 251, 1362, 402, False),
  # одежда и аксессуары
  'cl-hoodie': (38, 428, 137, 512, True), 'cl-sweater': (143, 428, 242, 512, True), 'cl-bluehoodie': (253, 426, 352, 512, True),
  'cl-tshirt': (43, 522, 133, 598, True), 'cl-striped': (148, 522, 238, 598, True), 'cl-skirt': (52, 603, 133, 672, True),
  'cl-shorts': (157, 603, 233, 672, True), 'cl-jeans': (262, 527, 358, 692, True), 'cl-cap': (392, 427, 468, 482, True),
  'cl-headphones': (472, 462, 538, 522, True), 'cl-bag': (395, 507, 465, 607, True), 'cl-backpack': (467, 532, 538, 637, True),
  # иконки
  'ic-house': (577, 440, 643, 508, True), 'ic-tree': (657, 437, 718, 510, True), 'ic-cart': (729, 449, 795, 508, True),
  'ic-book': (577, 532, 643, 590, True), 'ic-trophy': (652, 529, 722, 593, True), 'ic-heart': (735, 537, 795, 591, True),
  'ic-coin': (582, 612, 638, 668, True), 'ic-star': (657, 609, 718, 668, True), 'ic-gear': (735, 609, 795, 668, True),
  # элементы интерфейса
  'ui-portrait': (866, 476, 994, 610, False), 'ui-heart': (1016, 480, 1054, 514, True), 'ui-bolt': (1019, 520, 1051, 558, True),
  'ui-smile': (1016, 561, 1054, 598, True), 'ui-bar-red': (1064, 489, 1178, 507, True), 'ui-bar-yellow': (1064, 529, 1140, 547, True),
  'ui-bar-green': (1064, 569, 1210, 587, True), 'ui-dollar': (1322, 485, 1352, 524, True), 'ui-calendar': (1322, 552, 1356, 596, True),
  'ui-backpack': (1265, 635, 1311, 685, True), 'ui-pin': (1362, 636, 1406, 686, True), 'ui-gear': (1447, 633, 1499, 687, True),
  'ui-arrow-down': (1182, 646, 1202, 664, True),
  # инвентарь
  'it-apple': (557, 779, 603, 828, True), 'it-book': (620, 782, 674, 825, True), 'it-bottle': (698, 775, 728, 832, True),
  'it-bread': (755, 782, 803, 823, True), 'it-flower': (820, 774, 868, 831, True), 'it-laptop': (550, 854, 607, 901, True),
  'it-headphones': (620, 852, 675, 901, True), 'it-shirt': (685, 850, 743, 900, True), 'it-phone': (760, 849, 801, 902, True),
  'it-star': (821, 851, 869, 899, True), 'it-left': (617, 928, 642, 962, True), 'it-right': (783, 928, 808, 962, True),
  # прочее
  'el-clock': (1188, 748, 1308, 868, True), 'el-sprig': (1336, 742, 1404, 852, True), 'el-sparkle': (1436, 745, 1505, 852, True),
  'el-sign': (1322, 857, 1518, 1002, True), 'el-star': (1072, 908, 1138, 972, True), 'el-plus': (1097, 826, 1143, 878, True),
  'el-check-on': (937, 882, 983, 928, True), 'el-check-off': (1002, 882, 1048, 928, True), 'el-minus': (937, 932, 983, 978, True),
  'el-bubble': (1152, 886, 1308, 980, True),
  # главное меню целиком
  'menu': (20, 722, 493, 997, False),
}

def paper_like(c):
  r, g, b = c
  return r > 200 and g > 180 and b > 150 and r - b < 75 and abs(r - g) < 40

def cutout(img):
  img = img.convert('RGBA'); w, h = img.size; px = img.load()
  seen = bytearray(w * h); q = deque()
  for x in range(w):
    q.append((x, 0)); q.append((x, h - 1))
  for y in range(h):
    q.append((0, y)); q.append((w - 1, y))
  while q:
    x, y = q.popleft()
    if x < 0 or y < 0 or x >= w or y >= h or seen[y * w + x]: continue
    seen[y * w + x] = 1
    if not paper_like(px[x, y][:3]): continue
    px[x, y] = (0, 0, 0, 0)
    q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
  # мягкий край: полупрозрачные пиксели, граничащие с удалённым фоном и похожие на бумагу
  for y in range(1, h - 1):
    for x in range(1, w - 1):
      if px[x, y][3] and any(px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
        r, g, b, a = px[x, y]
        if r > 185 and g > 165: px[x, y] = (r, g, b, 110)
  return img

for name, (x0, y0, x1, y1, tr) in CUT.items():
  c = im.crop((x0, y0, x1, y1))
  c = c.resize((c.width * 2, c.height * 2), Image.LANCZOS)
  if tr: c = cutout(c)
  c.save(OUT + name + '.png', optimize=True)
# фактура бумаги для фона: берём пустой участок мудборда
im.crop((470, 345, 556, 371)).save(OUT + 'paper-sample.png')
print('ok', len(CUT))

# Меню без надписи «Life Simulator»: убираем только буквы (тёмные штрихи), подставляя соседнее небо
# из той же строки. Название игры (Coin Toss) накладывается текстом тем же шрифтом.
import random
random.seed(1)
m = im.crop((20, 741, 493, 997)).copy(); px = m.load()
x0, y0, x1, y1 = 160, 0, 345, 85          # область надписи внутри картинки меню
dark = set()
for y in range(y0, y1):
  for x in range(x0, x1):
    r, g, b = px[x, y]
    if r + g + b < 420 and r > b - 10: dark.add((x, y))
mask = set()
for (x, y) in dark:
  for dx in range(-3, 4):
    for dy in range(-3, 4): mask.add((x + dx, y + dy))
# Заполнение «луковицей»: каждый пиксель маски берёт цвет случайного уже известного соседа
# (радиус 4), снаружи внутрь. Так сохраняется карандашная фактура неба без синих пятен.
known = lambda x, y: (x, y) not in mask
todo = set(mask)
while todo:
  layer = []
  for (x, y) in todo:
    nb = [(x + dx, y + dy) for dx in range(-4, 5) for dy in range(-4, 5)
          if (dx or dy) and (x + dx, y + dy) not in todo and 0 <= x + dx < m.width and 0 <= y + dy < m.height]
    if len(nb) >= 6: layer.append(((x, y), nb))
  if not layer: break
  for (p, nb) in layer:
    q = random.choice(nb); px[p] = px[q]
  for (p, _) in layer: todo.discard(p)
m = m.resize((m.width * 2, m.height * 2), Image.LANCZOS)
m.save(OUT + 'menu-clean.png', optimize=True)

# Головы для портрета: квадрат из верхней части персонажа (те же пиксели мудборда).
HEADS = {'boy1': (0.50, 0.02, 0.80), 'boy2': (0.50, 0.02, 0.84), 'girl2': (0.53, 0.06, 0.88)}
for k, (cx, top, side) in HEADS.items():
  c = Image.open(OUT + f'char-{k}.png')
  s = int(c.width * side); x = int(c.width * cx - s / 2); y = int(c.height * top)
  c.crop((x, y, x + s, y + s)).save(OUT + f'head-{k}.png', optimize=True)

# Сглаживание: убираем карандашную зернистость, формы и цвета остаются (одобрено по превью).
import cv2, glob, numpy as np
for f in sorted(glob.glob(OUT + '*.png')):
  im = cv2.imread(f, cv2.IMREAD_UNCHANGED)
  rgb = np.ascontiguousarray(im[:, :, :3])
  out = cv2.pyrMeanShiftFiltering(rgb, 8, 28)
  out = cv2.bilateralFilter(out, 7, 40, 7)
  if im.shape[2] == 4: out = np.dstack([out, cv2.GaussianBlur(im[:, :, 3], (3, 3), 0)])
  cv2.imwrite(f, out)
