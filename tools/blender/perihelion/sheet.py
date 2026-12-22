"""Contact sheet: sheet.py out.jpg cols width img..."""
import sys
from PIL import Image
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ims = [Image.open(p).convert('RGB') for p in sys.argv[4:]]
h = round(w * ims[0].height / ims[0].width); rows = -(-len(ims) // cols); S = Image.new('RGB', (cols * w + (cols - 1) * 4, rows * h + (rows - 1) * 4), (40, 40, 40))
for i, m in enumerate(ims): S.paste(m.resize((w, h), Image.LANCZOS), ((i % cols) * (w + 4), (i // cols) * (h + 4)))
S.save(out, quality=88)
