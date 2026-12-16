"""Remove the "Permits, Inspections, Interconnection, PTO, and Third-Party Delay" section from page 7 of a contract template.

The page is one text block with relative Td moves. This drops every text operator before the next
section ("No Waiver ...") and moves that section up to the top of the page, so the removed text is gone
from the page content (not just covered).
"""
import re, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, DecodedStreamObject

def strip(src, dst, page_index=6):
    w = PdfWriter(clone_from=PdfReader(src))
    page = w.pages[page_index]
    data = page.get_contents().get_data().decode("latin-1")
    lines = data.split("\n")
    # decode helper: glyph code = char - 0x1F for this font family
    def dec(hexs):
        codes = [int(hexs[i:i+4], 16) for i in range(0, len(hexs), 4)]
        return "".join(chr(c + 0x1F) if c else "" for c in codes)
    x = y = 0.0
    tj = []  # (line_index, text, x, y)
    td_lines = {}
    for i, l in enumerate(lines):
        m = re.match(r"\s*(-?[\d.]+)\s+(-?[\d.]+)\s+Td\s*$", l)
        if m:
            x += float(m.group(1)); y += float(m.group(2)); td_lines[i] = (x, y)
        m = re.match(r"\s*<([0-9A-Fa-f]+)>Tj\s*$", l)
        if m:
            tj.append((i, dec(m.group(1)), x, y))
    # the first Tj is the bullet glyph; the heading is the second
    heading = [t for t in tj if t[1].startswith("Permits, Inspections")][0]
    nxt = next(t for t in tj if t[1].startswith("No Waiver"))
    # bullet Tj sits just before the heading Tj of the next section
    idx = tj.index(nxt)
    bullet = tj[idx - 1]
    assert bullet[3] == nxt[3], "bullet and heading not on one line"
    # find the Td line that positions the bullet, and the Tf line before it
    bi = bullet[0]
    td_i = max(i for i in td_lines if i < bi)
    tf_i = max(i for i in range(bi) if re.match(r"\s*/\S+\s+[\d.]+\s+Tf\s*$", lines[i]))
    first_y = td_lines[min(td_lines)][1]
    bx, by = td_lines[td_i]
    # keep BT and the initial "0 i" style ops that precede the first Td
    head = []
    for i, l in enumerate(lines):
        if i >= min(td_lines):
            break
        head.append(l)
    first_tf = next(i for i in range(len(lines)) if re.match(r"\s*/\S+\s+[\d.]+\s+Tf\s*$", lines[i]))
    new = head[:first_tf] if first_tf < min(td_lines) else head
    new = [l for l in head if not re.match(r"\s*/\S+\s+[\d.]+\s+Tf\s*$", l)]
    new.append(lines[tf_i])
    new.append("%s %s Td" % (round(bx, 3), round(first_y, 3)))
    dy = first_y - by
    first_et = next(i for i in range(td_i, len(lines)) if lines[i].strip() == "ET")
    for i in range(td_i + 1, len(lines)):
        l = lines[i]
        m = re.match(r"\s*(1 0 0 1) (-?[\d.]+) (-?[\d.]+) Tm\s*$", l)
        if m and i < first_et:
            # absolute text matrix later in the same block: move it up with the rest
            l = "%s %s %s Tm" % (m.group(1), m.group(2), round(float(m.group(3)) + dy, 3))
        new.append(l)
    stream = DecodedStreamObject()
    stream.set_data("\n".join(new).encode("latin-1"))
    page[NameObject("/Contents")] = w._add_object(stream)
    w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    for p in w.pages:
        p.compress_content_streams()
    with open(dst, "wb") as fh:
        w.write(fh)
    print(dst, "moved", nxt[1][:30], "from y", round(by, 1), "to", round(first_y, 1), "shift", round(first_y - by, 1))

strip(sys.argv[1], sys.argv[2])
