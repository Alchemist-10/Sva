import qrcode from "qrcode-generator";

// Error correction M: the invite is scanned from a phone screen, often at an angle, and M is the
// usual balance between size and recovery. Type 0 lets the library pick the smallest version that
// fits the text, so the same link always gives the same matrix.
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const rows: boolean[][] = [];
  for (let r = 0; r < n; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < n; c++) row.push(qr.isDark(r, c));
    rows.push(row);
  }
  return rows;
}
