"""Build the working contract templates used by the proposal tool.

Reads the originals (never modified) and writes cleaned copies:
- clears the sample customer values and their stale appearance streams
- removes the Acrobat-only JavaScript format actions (the tool writes formatted text)
- splits the shared Text6 field into "Panel Qty" and "Inverter Qty"
- renames the misplaced "Start Date" field (it sits on the finish-date blank) to
  "Finish Date" and adds a real "Start Date" field on the start-date blank
- normalizes widget rectangles

Usage (originals are never modified):
  python prepare-templates.py NJ_CONTRACT_TEMPLATE_CASH_MILESTONES.pdf nj-contract-template.pdf
  python prepare-templates.py PA_CONTRACT.pdf pa-contract-template.pdf
Then base64 each output into src/lib/contract/templates/<state>-contract-template.ts.
"""
import sys, subprocess
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, TextStringObject, ArrayObject, DictionaryObject, NumberObject, FloatObject

SRC = sys.argv[1]
OUT = sys.argv[2]

r = PdfReader(SRC)
w = PdfWriter(clone_from=r)
af = w._root_object["/AcroForm"]
fields = af["/Fields"]

def clean(obj):
    for k in ("/V", "/AP", "/AA"):
        if k in obj:
            del obj[k]
    # Some widgets store Rect with y1 > y2; normalize so appearance boxes are positive.
    if "/Rect" in obj:
        x1, y1, x2, y2 = [float(v) for v in obj["/Rect"]]
        obj[NameObject("/Rect")] = ArrayObject([FloatObject(min(x1, x2)), FloatObject(min(y1, y2)), FloatObject(max(x1, x2)), FloatObject(max(y1, y2))])

new_fields = ArrayObject()
start_da = None
for ref in list(fields):
    f = ref.get_object()
    name = f.get("/T")
    clean(f)
    kids = f.get("/Kids")
    if kids:
        for k in kids:
            clean(k.get_object())
    if name == "Text6":
        kid_objs = sorted([k for k in kids], key=lambda k: -float(k.get_object()["/Rect"][1]))
        for kref, new_name in zip(kid_objs, ["Panel Qty", "Inverter Qty"]):
            k = kref.get_object()
            if "/Parent" in k:
                del k["/Parent"]
            k[NameObject("/T")] = TextStringObject(new_name)
            k[NameObject("/FT")] = NameObject("/Tx")
            k[NameObject("/DA")] = f["/DA"]
            k[NameObject("/Q")] = NumberObject(1)
            new_fields.append(kref)
        continue
    if name == "Start Date":
        f[NameObject("/T")] = TextStringObject("Finish Date")
        start_da = f["/DA"]
    new_fields.append(ref)

# locate the start-date blank on page 5 ("Work begins on ____")
p5 = 4
txt = subprocess.run(["pdftotext", "-f", "5", "-l", "5", "-bbox", SRC, "-"], capture_output=True, text=True).stdout
import re
words = re.findall(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<', txt)
rect = None
for i, wd in enumerate(words):
    if wd[4] == "on" and i >= 2 and words[i-1][4] == "begins" and i + 1 < len(words) and words[i+1][4].startswith("___"):
        x1, y1, x2, y2, _ = words[i+1]
        page_h = float(w.pages[p5].mediabox.height)
        rect = [float(x1), page_h - float(y2) - 1.5, float(x2), page_h - float(y1) + 1.5]
        break
if rect is None:
    raise SystemExit("start blank not found")
page = w.pages[p5]
widget = DictionaryObject({
    NameObject("/Type"): NameObject("/Annot"),
    NameObject("/Subtype"): NameObject("/Widget"),
    NameObject("/FT"): NameObject("/Tx"),
    NameObject("/T"): TextStringObject("Start Date"),
    NameObject("/Rect"): ArrayObject([FloatObject(v) for v in rect]),
    NameObject("/F"): NumberObject(4),
    NameObject("/DA"): start_da,
    NameObject("/Q"): NumberObject(1),
    NameObject("/P"): page.indirect_reference,
})
wref = w._add_object(widget)
if "/Annots" not in page:
    page[NameObject("/Annots")] = ArrayObject()
page["/Annots"].append(wref)
new_fields.append(wref)

af[NameObject("/Fields")] = new_fields
if "/NeedAppearances" in af:
    del af["/NeedAppearances"]
w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
for p in w.pages:
    p.compress_content_streams()
with open(OUT, "wb") as fh:
    w.write(fh)
print(OUT, "start rect", [round(v,1) for v in rect])
