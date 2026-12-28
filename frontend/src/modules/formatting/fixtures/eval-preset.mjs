import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { createServer } from "vite";

const FIXTURES_DIR = fileURLToPath(new URL(".", import.meta.url));
const FRONTEND_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

function parseOutDir(argv) {
  const idx = argv.indexOf("--out");
  if (idx === -1) return null;
  const val = argv[idx + 1];
  if (!val) throw new Error("Thiếu đường dẫn sau cờ --out");
  return path.resolve(val);
}

const OUT_ROOT = parseOutDir(process.argv.slice(2));
const OUT_PRESET = OUT_ROOT ? path.join(OUT_ROOT, "preset") : null;

const { window } = new JSDOM();
globalThis.DOMParser = window.DOMParser;
globalThis.XMLSerializer = window.XMLSerializer;

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const FIXTURES = [
  "van-ban-thuong.docx",
  "co-bang.docx",
  "co-hinh.docx",
  "co-cong-thuc.docx",
  "co-muc-luc.docx",
  "dai-tren-100-trang.docx",
  "cai-lenh.docx",
];

const BODY_STYLE_RE = /^(Normal|BodyText\d*|TextBody|BodyTextFirstIndent)$/i;
const twipsToCm = (v) => (Number(v) * 2.54) / 1440;
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const fmtMs = (v) => v.toFixed(1).replace(".", ",");

async function main() {
  if (OUT_PRESET) await mkdir(OUT_PRESET, { recursive: true });
  const vite = await createServer({
    root: FRONTEND_ROOT,
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "error",
  });

  try {
    const { readDocx, paragraphs } = await vite.ssrLoadModule("/src/modules/formatting/services/docx-read.ts");
    const { applyOps } = await vite.ssrLoadModule("/src/modules/formatting/services/docx-apply.ts");
    const { snapshot, diffSnapshots } = await vite.ssrLoadModule("/src/modules/formatting/services/docx-snapshot.ts");
    const { all, attr, child, xml } = await vite.ssrLoadModule("/src/modules/formatting/services/docx-xml.ts");
    const optChild = (el, tag) => (el ? child(el, tag) : undefined);
    const { FORMAT_PRESETS, presetPlan } = await vite.ssrLoadModule("/src/modules/formatting/services/presets.ts");
    const { parsePlanRequest } = await vite.ssrLoadModule("/src/modules/formatting/services/plan-request.ts");

    const gtAll = JSON.parse(await readFile(path.join(FIXTURES_DIR, "ground-truth.json"), "utf-8"));
    const results = [];
    const bugChecks = {};

    async function loadDoc(blob) {
      const zip = await JSZip.loadAsync(await blob.arrayBuffer());
      const doc = await xml(zip, "word/document.xml", "document");
      const body = child(doc, "body");
      const sections = all(body, "sectPr").filter((s) => ["body", "pPr"].includes(s.parentElement?.localName ?? ""));
      return { zip, doc, body, sections };
    }

    function evaluateCompliance(beforeDoc, afterDoc, afterSnap, preset) {
      const expected = {
        wCm: preset.page.paper === "A4" ? 21 : 29.7,
        hCm: preset.page.paper === "A4" ? 29.7 : 42,
        orient: preset.page.orientation,
        margins: preset.page.marginsCm,
        font: preset.body.font,
        sizePt: preset.body.sizePt,
        lineSpacing: preset.body.lineSpacing,
        align: preset.body.align === "justify" ? "both" : "left",
        indentCm: preset.body.firstLineIndentCm,
      };

      const checks = {};
      const sectionSizes = afterDoc.sections.map((s) => {
        const pg = child(s, "pgSz");
        return {
          w: twipsToCm(attr(pg, "w") ?? "0"),
          h: twipsToCm(attr(pg, "h") ?? "0"),
          orient: attr(pg, "orient") ?? "portrait",
        };
      });
      checks.paper = sectionSizes.every(
        (s) => near(s.w, expected.wCm, 0.1) && near(s.h, expected.hCm, 0.1) && s.orient === expected.orient,
      );

      const secMargins = afterDoc.sections.map((s) => {
        const m = child(s, "pgMar");
        return {
          top: twipsToCm(attr(m, "top") ?? "0"),
          bottom: twipsToCm(attr(m, "bottom") ?? "0"),
          left: twipsToCm(attr(m, "left") ?? "0"),
          right: twipsToCm(attr(m, "right") ?? "0"),
        };
      });
      checks.marginTop = secMargins.every((m) => near(m.top, expected.margins.top, 0.05));
      checks.marginBottom = secMargins.every((m) => near(m.bottom, expected.margins.bottom, 0.05));
      checks.marginLeft = secMargins.every((m) => near(m.left, expected.margins.left, 0.05));
      checks.marginRight = secMargins.every((m) => near(m.right, expected.margins.right, 0.05));

      const beforeRows = paragraphs(beforeDoc.body);
      const afterRows = paragraphs(afterDoc.body);
      const bodyRows = afterRows.filter((r) => r.editable && BODY_STYLE_RE.test(r.style) && r.text.trim().length > 0);
      let fontBad = 0;
      let sizeBad = 0;
      let lineBad = 0;
      let alignBad = 0;
      let indentBad = 0;

      for (const { p } of bodyRows) {
        const pPr = optChild(p, "pPr");
        const lineVal = Number(attr(optChild(pPr, "spacing"), "line") ?? "0");
        if (!near(lineVal / 240, expected.lineSpacing, 0.02)) lineBad++;
        const jcVal = attr(optChild(pPr, "jc"), "val") ?? "";
        if (jcVal !== expected.align) alignBad++;
        if (!optChild(pPr, "numPr")) {
          const fl = Number(attr(optChild(pPr, "ind"), "firstLine") ?? "0");
          if (!near(twipsToCm(fl), expected.indentCm, 0.05)) indentBad++;
        }
        for (const r of all(p, "r")) {
          if (!optChild(r, "t")) continue;
          const rPr = optChild(r, "rPr");
          const rFonts = optChild(rPr, "rFonts");
          if (attr(rFonts, "ascii") !== expected.font) fontBad++;
          const sz = Number(attr(optChild(rPr, "sz"), "val") ?? "0");
          if (!near(sz / 2, expected.sizePt, 0.1)) sizeBad++;
        }
      }
      checks.bodyFont = bodyRows.length > 0 && fontBad === 0;
      checks.bodySizePt = bodyRows.length > 0 && sizeBad === 0;
      checks.bodyLineSpacing = bodyRows.length > 0 && lineBad === 0;
      checks.bodyAlign = bodyRows.length > 0 && alignBad === 0;
      checks.bodyFirstLineIndent = bodyRows.length > 0 && indentBad === 0;

      const hasHdrPage = afterSnap.headers.some((h) => h.pageFields > 0);
      const hasFtrPage = afterSnap.footers.some((f) => f.pageFields > 0);
      checks.pageNumber = hasFtrPage && !hasHdrPage;

      const coverCenterLost = beforeRows.some((b, i) => {
        if (b.inTable || !b.text.trim()) return false;
        const bJc = attr(optChild(optChild(b.p, "pPr"), "jc"), "val");
        const aJc = attr(optChild(optChild(afterRows[i]?.p, "pPr"), "jc"), "val");
        return bJc === "center" && aJc !== "center";
      });
      const doublePageNumber = hasHdrPage && hasFtrPage;
      const beforeOrients = beforeDoc.sections.map((s) => attr(child(s, "pgSz"), "orient") ?? "portrait");
      const afterOrients = afterDoc.sections.map((s) => attr(child(s, "pgSz"), "orient") ?? "portrait");
      const landscapeRotated =
        beforeOrients.includes("landscape") &&
        beforeOrients.some((o, i) => o === "landscape" && afterOrients[i] !== "landscape");

      const layoutIssues = [];
      if (doublePageNumber) layoutIssues.push("Trùng PAGE header & footer (#2)");
      if (coverCenterLost) layoutIssues.push("Mất căn giữa (#1)");
      if (landscapeRotated) layoutIssues.push("Section ngang xoay dọc (#7)");
      const layoutOk = layoutIssues.length === 0;

      const notes = [];
      if (doublePageNumber) notes.push("Trùng số trang ở cả đầu trang (header) và chân trang (footer)");
      if (!checks.paper) notes.push(`Khổ/hướng section: ${JSON.stringify(sectionSizes)}`);
      if (fontBad) notes.push(`bodyFont lệch ${fontBad} run`);
      if (sizeBad) notes.push(`bodySizePt lệch ${sizeBad} run`);
      if (lineBad) notes.push(`bodyLineSpacing lệch ${lineBad} đoạn`);
      if (alignBad) notes.push(`bodyAlign lệch ${alignBad} đoạn`);
      if (indentBad) notes.push(`bodyFirstLineIndent lệch ${indentBad} đoạn`);

      const ftrPart =
        afterSnap.footers.find((f) => f.type === "default" && f.pageFields > 0) ??
        afterSnap.footers.find((f) => f.pageFields > 0);

      const keys = [
        "paper",
        "marginTop",
        "marginBottom",
        "marginLeft",
        "marginRight",
        "bodyFont",
        "bodySizePt",
        "bodyLineSpacing",
        "bodyAlign",
        "bodyFirstLineIndent",
        "pageNumber",
      ];
      const passed = keys.filter((k) => checks[k]).length;
      const failedAttrs = keys.filter((k) => !checks[k]);
      return {
        passed,
        total: keys.length,
        pct: Math.round((passed / keys.length) * 1000) / 10,
        failedAttrs,
        layoutOk,
        layoutIssues,
        notes,
        eligibleBodyCount: bodyRows.length,
        hasHdrPage,
        hasFtrPage,
        ftrPath: ftrPart?.path ?? null,
      };
    }

    for (const fileName of FIXTURES) {
      const fullPath = path.join(FIXTURES_DIR, fileName);
      const bytes = await readFile(fullPath);
      const input = new File([bytes], fileName, { type: DOCX_MIME });
      const beforeSnap = await snapshot(input);
      const beforeDoc = await loadDoc(input);

      for (const preset of FORMAT_PRESETS) {
        const t0 = performance.now();
        const outline = await readDocx(input);
        const t1 = performance.now();
        const plan = presetPlan(preset);
        const ops = plan.ops.map((o) => o.op);
        const output = await applyOps(input, ops);
        const t2 = performance.now();

        let outFile = null;
        if (OUT_PRESET) {
          const stem = fileName.replace(/\.docx$/i, "");
          outFile = path.join(OUT_PRESET, `${stem}__${preset.id}.docx`);
          await writeFile(outFile, Buffer.from(await output.arrayBuffer()));
        }

        const afterSnap = await snapshot(output);
        const afterDoc = await loadDoc(output);
        const diffs = diffSnapshots(beforeSnap, afterSnap);
        const compliance = evaluateCompliance(beforeDoc, afterDoc, afterSnap, preset);

        let footerJc = null;
        if (compliance.ftrPath) {
          const ftrXml = await xml(afterDoc.zip, compliance.ftrPath, "ftr");
          footerJc = attr(all(ftrXml, "jc")[0], "val") ?? null;
          if (footerJc !== preset.pageNumber.position) {
            compliance.failedAttrs.push("pageNumberAlign");
            compliance.notes.push(`Footer jc=${footerJc} != ${preset.pageNumber.position}`);
          }
        }

        results.push({
          file: fileName,
          presetId: preset.id,
          outFile,
          paragraphsTotal: outline.paragraphs.length,
          snapshotOk: diffs.length === 0,
          snapshotDiffs: diffs,
          compliance,
          footerJc,
          readMs: Math.round((t1 - t0) * 10) / 10,
          applyMs: Math.round((t2 - t1) * 10) / 10,
          totalMs: Math.round((t2 - t0) * 10) / 10,
        });

        if (fileName === "van-ban-thuong.docx" && preset.id === "course-report") {
          const beforeRows = paragraphs(beforeDoc.body);
          const afterRows = paragraphs(afterDoc.body);
          const coverBefore = beforeRows.slice(0, 6).map((r) => ({
            text: r.text,
            jc: attr(optChild(optChild(r.p, "pPr"), "jc"), "val") ?? null,
            firstLine: attr(optChild(optChild(r.p, "pPr"), "ind"), "firstLine") ?? null,
          }));
          const coverAfter = afterRows.slice(0, 6).map((r) => ({
            text: r.text,
            jc: attr(optChild(optChild(r.p, "pPr"), "jc"), "val") ?? null,
            firstLine: attr(optChild(optChild(r.p, "pPr"), "ind"), "firstLine") ?? null,
          }));
          bugChecks.bug1_coverCenterLost = {
            before: coverBefore,
            after: coverAfter,
            confirmed: coverBefore.some((b, i) => b.jc === "center" && coverAfter[i]?.jc === "both"),
          };

          const listRowsAfter = afterRows.filter((r) => optChild(optChild(r.p, "pPr"), "numPr"));
          const listStylesAndFonts = listRowsAfter.map((r) => {
            const fonts = all(r.p, "r")
              .filter((rn) => optChild(rn, "t"))
              .map((rn) => attr(optChild(optChild(rn, "rPr"), "rFonts"), "ascii") ?? null);
            return { text: r.text.slice(0, 40), style: r.style, fonts };
          });
          bugChecks.bug3_listParagraphSkipped = {
            items: listStylesAndFonts,
            confirmed: listStylesAndFonts.some(
              (x) => !BODY_STYLE_RE.test(x.style) && x.fonts.some((f) => f !== preset.body.font),
            ),
          };

          const headingRowsAfter = afterRows.filter((r) => /^Heading/i.test(r.style));
          const headingFonts = headingRowsAfter.map((r) => ({
            text: r.text,
            style: r.style,
            fonts: all(r.p, "r")
              .filter((rn) => optChild(rn, "t"))
              .map((rn) => ({
                ascii: attr(optChild(optChild(rn, "rPr"), "rFonts"), "ascii") ?? null,
                asciiTheme: attr(optChild(optChild(rn, "rPr"), "rFonts"), "asciiTheme") ?? null,
              })),
          }));
          bugChecks.bug4_headingKeptOldFont = {
            items: headingFonts,
            confirmed: headingFonts.some((h) => h.fonts.some((f) => f.ascii !== preset.body.font)),
          };
        }

        if (fileName === "co-muc-luc.docx" && preset.id === "administrative") {
          bugChecks.bug2_doublePageNumber = {
            headers: afterSnap.headers,
            footers: afterSnap.footers,
            confirmed: afterSnap.headers.some((h) => h.pageFields > 0) && afterSnap.footers.some((f) => f.pageFields > 0),
          };
        }

        if (fileName === "dai-tren-100-trang.docx" && preset.id === "thesis") {
          const candidates = outline.paragraphs.filter((p) => !p.inTable && p.text.trim() !== "" && p.text.length < 120);
          const after400Texts = new Set(candidates.slice(400).map((p) => p.text));
          const gtLong = gtAll["dai-tren-100-trang.docx"] ?? [];
          const headingsAfter400 = gtLong.filter(
            (g) => ["heading1", "heading2", "heading3"].includes(g.style) && after400Texts.has(g.matchText),
          );
          bugChecks.bug5_longDocCandidates = {
            totalParagraphs: outline.paragraphs.length,
            shortCandidates: candidates.length,
            headingsAfter400: headingsAfter400.length,
            confirmed: candidates.length > 400 && headingsAfter400.length > 0,
          };

          const jsonBytes = Buffer.byteLength(
            JSON.stringify({ outline, presetId: "thesis", note: "", consent: true }),
            "utf-8",
          );
          const fake5001 = Array.from({ length: 5001 }, (_, i) => ({ id: i + 1, text: "a", style: "Normal", inTable: false }));
          bugChecks.bug6_apiLimits = {
            longDocPayloadBytes: jsonBytes,
            over2Mb: jsonBytes > 2_000_000,
            err5001: parsePlanRequest({
              outline: { page: outline.page, paragraphs: fake5001 },
              presetId: "thesis",
              consent: true,
              note: "",
            }),
          };

          const secBefore = beforeDoc.sections.map((s) => attr(child(s, "pgSz"), "orient") ?? "portrait");
          const secAfter = afterDoc.sections.map((s) => attr(child(s, "pgSz"), "orient") ?? "portrait");
          bugChecks.bug7_landscapeRotated = {
            before: secBefore,
            after: secAfter,
            confirmed: secBefore.includes("landscape") && !secAfter.includes("landscape"),
          };
        }

        if (["co-bang.docx", "co-hinh.docx", "co-cong-thuc.docx"].includes(fileName) && preset.id === "course-report") {
          const bRows = paragraphs(beforeDoc.body);
          const uneditableSample = bRows
            .filter((r) => !r.editable && !r.inTable && r.text.trim().length > 0)
            .map((r) => ({ id: r.id, style: r.style, text: r.text.slice(0, 80) }));
          bugChecks.bug8_uneditableSilently = bugChecks.bug8_uneditableSilently ?? {
            outlineHasEditableField: false,
            files: {},
          };
          bugChecks.bug8_uneditableSilently.outlineHasEditableField = "editable" in (outline.paragraphs[0] ?? {});
          bugChecks.bug8_uneditableSilently.files[fileName] = uneditableSample;
        }
      }
    }

    const summary = {
      generatedAt: new Date().toISOString(),
      totalCases: results.length,
      allSnapshotOk: results.every((r) => r.snapshotOk),
      avgCompliancePct: Math.round((results.reduce((s, r) => s + r.compliance.pct, 0) / results.length) * 10) / 10,
      results,
      bugChecks,
    };

    if (OUT_ROOT) {
      await writeFile(path.join(OUT_ROOT, "preset-results.json"), JSON.stringify(summary, null, 2), "utf-8");
    }

    console.log("| # | Tệp mẫu | Mẫu | Đoạn | Nội dung | Bố cục | Đúng mẫu | Ghi chú | read (ms) | apply (ms) | Tổng (ms) |");
    console.log("|---:|---|---|---:|---|---|---|---|---:|---:|---:|");
    results.forEach((r, idx) => {
      const note = r.compliance.layoutIssues.length ? r.compliance.layoutIssues.join("; ") : "—";
      const pctStr = `${r.compliance.pct.toString().replace(".", ",")}% (${r.compliance.passed}/${r.compliance.total})`;
      console.log(
        `| ${idx + 1} | \`${r.file}\` | \`${r.presetId}\` | ${r.paragraphsTotal} | ` +
        `${r.snapshotOk ? "Đạt" : "KHÔNG ĐẠT"} | ${r.compliance.layoutOk ? "Đạt" : "Không đạt"} | ` +
        `${pctStr} | ${note} | ${fmtMs(r.readMs)} | ${fmtMs(r.applyMs)} | ${fmtMs(r.totalMs)} |`,
      );
    });
    console.log("");
    console.log(
      `DONE ${results.length} cases | allSnapshotOk=${summary.allSnapshotOk} | avgCompliance=${summary.avgCompliancePct}%` +
      (OUT_ROOT ? ` | wrote=${OUT_ROOT}` : " | mode=dry-run (no files written)"),
    );
    for (const [k, v] of Object.entries(bugChecks)) {
      console.log(`BUG_CHECK ${k}: confirmed=${v.confirmed ?? "info"}`);
    }
    if (!summary.allSnapshotOk) process.exitCode = 1;
  } finally {
    await vite.close();
    window.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
