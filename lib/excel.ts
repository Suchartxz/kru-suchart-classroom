export async function excel(
  filename: string,
  sheets: { name: string; rows: (string | number | null | undefined)[][] }[],
) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  const used = new Set<string>();
  for (const source of sheets) {
    let base =
        source.name.replace(/[\\/\[\]*?:]/g, " ").slice(0, 26) || "รายงาน",
      name = base,
      i = 1;
    while (used.has(name)) name = base + " " + ++i;
    used.add(name);
    const sheet = book.addWorksheet(name);
    for (const raw of source.rows)
      sheet.addRow(
        raw.map((v) =>
          typeof v === "string" && /^[\s]*[=+@-]/.test(v) ? "'" + v : (v ?? ""),
        ),
      );
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF24449B" },
    };
    sheet.columns.forEach((col, i) => {
      col.width = Math.min(
        62,
        Math.max(14, ...source.rows.map((r) => String(r[i] ?? "").length + 4)),
      );
    });
  }
  const buffer = await book.xlsx.writeBuffer();
  download(
    filename + ".xlsx",
    new Blob([new Uint8Array(buffer as ArrayBuffer)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}
export function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
