import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ContractPlan, RoofModule } from "./contract-plan.ts";

/** Sizes for fields whose template font size is 0 (auto), close to the sample contracts. */
const AUTO_SIZES: Record<string, number> = {
  Text1: 12,
  Text2: 12,
  Text3: 12,
  Text5: 12,
  "Panel Qty": 10,
  "Inverter Qty": 10,
  Text11: 9,
  Text40: 10,
  "Start Date": 10,
  "Finish Date": 10,
  "TOTAL PRICE": 12,
};

const PAGE_W = 612;
const PAGE_H = 792;
const LEFT = 72;
const RIGHT = 540;
const BOTTOM = 72;

type Fonts = { times: PDFFont; timesBold: PDFFont; helv: PDFFont; helvBold: PDFFont };

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(next, size) <= width || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function footer(page: PDFPage, fonts: Fonts, label: string) {
  page.drawText("Public Service Solar", { x: 36, y: 22, size: 7, font: fonts.times });
  const width = fonts.times.widthOfTextAtSize(label, 7);
  page.drawText(label, { x: PAGE_W - 36 - width, y: 22, size: 7, font: fonts.times });
}

/** Draws the roof module on new pages inserted after page 2. Returns how many pages were added. */
function drawRoofModule(doc: PDFDocument, roof: RoofModule, fonts: Fonts, insertAt: number): number {
  const pages: PDFPage[] = [];
  let page = doc.insertPage(insertAt, [PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - 60;
  const room = (needed: number) => {
    if (y - needed >= BOTTOM) return;
    page = doc.insertPage(insertAt + pages.length, [PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - 60;
  };

  page.drawText(roof.heading, { x: LEFT, y, size: 14, font: fonts.timesBold });
  y -= 28;

  const size = 12;
  const leading = 14.5;
  const textX = LEFT + 20;
  for (const bullet of roof.bullets) {
    const lines = wrap(bullet, fonts.times, size, RIGHT - textX);
    room(lines.length * leading + 4);
    page.drawText("\u2022", { x: LEFT + 6, y, size, font: fonts.times });
    for (const line of lines) {
      page.drawText(line, { x: textX, y, size, font: fonts.times });
      y -= leading;
    }
    y -= 4;
  }

  // Warranty and its own signature section stay together.
  const paragraph = wrap(roof.warrantyParagraph, fonts.times, size, RIGHT - LEFT);
  room(36 + paragraph.length * leading + 90);
  y -= 22;
  const headingSize = 14;
  const headingWidth = fonts.timesBold.widthOfTextAtSize(roof.warrantyHeading, headingSize);
  const headingX = (PAGE_W - headingWidth) / 2;
  page.drawText(roof.warrantyHeading, { x: headingX, y, size: headingSize, font: fonts.timesBold });
  page.drawLine({ start: { x: headingX, y: y - 2 }, end: { x: headingX + headingWidth, y: y - 2 }, thickness: 0.8 });
  y -= 20;
  for (const line of paragraph) {
    const width = fonts.times.widthOfTextAtSize(line, size);
    page.drawText(line, { x: (PAGE_W - width) / 2, y, size, font: fonts.times });
    y -= leading;
  }
  y -= 28;

  const tags = roof.signatureTags;
  const rows: [string, string, string][] = [
    ["Signature", tags.buyer1Signature, tags.buyer2Signature],
    ["Date", tags.buyer1Date, tags.buyer2Date],
  ];
  for (const [label, left, right] of rows) {
    for (const [labelRight, lineStart, lineEnd, tag] of [
      [LEFT + 38, LEFT + 46, LEFT + 230, left],
      [LEFT + 286, LEFT + 294, RIGHT + 36, right],
    ] as const) {
      const labelWidth = fonts.times.widthOfTextAtSize(label, 10);
      page.drawText(label, { x: labelRight - labelWidth, y, size: 10, font: fonts.times });
      page.drawLine({ start: { x: lineStart, y: y - 2 }, end: { x: lineEnd, y: y - 2 }, thickness: 0.6 });
      // E-sign anchor, white like the template's own tags.
      page.drawText(tag, { x: lineStart + 6, y: y + 1, size: 10, font: fonts.helv, color: rgb(1, 1, 1) });
    }
    y -= 24;
  }

  // Source footer only ("Public Service Solar"); no added page label.
  pages.forEach((item) => footer(item, fonts, ""));
  return pages.length;
}

export async function renderContractPdf(plan: ContractPlan, templateBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(templateBytes);
  const fonts: Fonts = {
    times: await doc.embedFont(StandardFonts.TimesRoman),
    timesBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    helv: await doc.embedFont(StandardFonts.Helvetica),
    helvBold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const form = doc.getForm();
  for (const [name, value] of Object.entries(plan.fields)) {
    const field = form.getTextField(name);
    field.setText(value);
    // Some template DA strings escape the slash as a backslash-057 octal escape, which pdf-lib does not decode.
    const fieldDa = (field.acroField.getDefaultAppearance() ?? "").replace(/\\057/g, "/");
    let font = fonts.helv;
    field.acroField.getWidgets().forEach((widget, index) => {
      const da = (widget.getDefaultAppearance() ?? "").replace(/\\057/g, "/") || fieldDa;
      const match = /\/(\w+)\s+([\d.]+)\s+Tf/.exec(da);
      const fontName = match?.[1] ?? "Helv";
      const daSize = Number(match?.[2] ?? 0);
      const widgetFont = fontName === "TiBo" ? fonts.timesBold : fontName === "HeBo" ? fonts.helvBold : fonts.helv;
      // Shrink to fit so long names, addresses and models are never clipped.
      const room = widget.getRectangle().width - 6;
      const fit = Math.floor((room / Math.max(1, widgetFont.widthOfTextAtSize(value, 1))) * 10) / 10;
      const size = Math.max(6, Math.min(daSize > 0 ? daSize : (AUTO_SIZES[name] ?? 11), fit));
      widget.setDefaultAppearance("/" + fontName + " " + size + " Tf 0 g");
      if (index === 0) font = widgetFont;
    });
    field.acroField.setDefaultAppearance(field.acroField.getWidgets()[0]?.getDefaultAppearance() ?? "/Helv 11 Tf 0 g");
    field.updateAppearances(font);
  }
  if (plan.roofModule) drawRoofModule(doc, plan.roofModule, fonts, 2);
  doc.setTitle("Public Service Solar Contract");
  return doc.save({ updateFieldAppearances: false });
}
