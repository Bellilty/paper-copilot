import type {
  ArtifactResult,
  PaperDraft,
  PaperSectionInputs,
  PaperExport,
  PaperMetadata,
  PaperSectionText,
} from "@/lib/schema/paperBuilderSchema";
import { groupArtifactsBySection } from "@/lib/paperBuilder/paperMapping";
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from "docx";
import PDFDocument from "pdfkit";

function fillSection(input?: string, fallback?: string): string {
  const trimmed = (input ?? "").trim();
  if (trimmed.length > 0) return trimmed;
  return fallback ?? "TODO: Provide content for this section.";
}

export function buildPaperDraft(
  input: PaperSectionInputs,
  artifacts: ArtifactResult[]
): PaperDraft {
  const sections: PaperSectionText = {
    abstract: fillSection(input.sections.abstract, "TODO: Provide an abstract."),
    introduction: fillSection(
      input.sections.introduction,
      "TODO: Provide introduction and motivation."
    ),
    methods: fillSection(input.sections.methods, "TODO: Provide methods and setup."),
    results: fillSection(input.sections.results, "TODO: Provide results and analysis."),
    discussion: fillSection(input.sections.discussion, "TODO: Provide discussion."),
    limitations: input.sections.limitations,
    acknowledgements: input.sections.acknowledgements,
  };

  return {
    metadata: input.metadata,
    domain: input.domain,
    sections,
    artifacts,
    references: [],
  };
}

function escapeLatex(input: string): string {
  return input
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/%/g, "\\%")
    .replace(/&/g, "\\&")
    .replace(/_/g, "\\_")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}");
}

export function renderLatex(draft: PaperDraft, template: string = "article"): string {
  const meta = draft.metadata;
  const sections = draft.sections;
  const docClass =
    template === "ieee"
      ? "IEEEtran"
      : template === "acm"
      ? "acmart"
      : template === "neurips"
      ? "neurips_2023"
      : template === "acl"
      ? "acl"
      : "article";
  const title = escapeLatex(meta.title);
  const authors = escapeLatex((meta.authors ?? []).join(", "));
  const abstract = escapeLatex(sections.abstract ?? "");
  const intro = escapeLatex(sections.introduction ?? "");
  const methods = escapeLatex(sections.methods ?? "");
  const results = escapeLatex(sections.results ?? "");
  const discussion = escapeLatex(sections.discussion ?? "");
  const limitations = escapeLatex(sections.limitations ?? "");

  return [
    `\\documentclass{${docClass}}`,
    "\\usepackage[margin=1in]{geometry}",
    "\\title{" + title + "}",
    "\\author{" + (authors || "Anonymous") + "}",
    "\\begin{document}",
    "\\maketitle",
    "\\begin{abstract}",
    abstract,
    "\\end{abstract}",
    "\\section{Introduction}",
    intro,
    "\\section{Methods}",
    methods,
    "\\section{Results}",
    results,
    "\\section{Discussion}",
    discussion,
    limitations ? "\\section{Limitations}\n" + limitations : "",
    "\\end{document}",
  ].join("\n\n");
}

export async function renderDocxBase64(draft: PaperDraft): Promise<string> {
  const meta: PaperMetadata = draft.metadata;
  const sections = draft.sections;
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: meta.title, heading: HeadingLevel.TITLE }),
          new Paragraph({ text: (meta.authors ?? []).join(", ") }),
          new Paragraph({ text: "" }),
          new Paragraph({ text: "Abstract", heading: HeadingLevel.HEADING_1 }),
          new Paragraph(sections.abstract ?? ""),
          new Paragraph({ text: "Introduction", heading: HeadingLevel.HEADING_1 }),
          new Paragraph(sections.introduction ?? ""),
          new Paragraph({ text: "Methods", heading: HeadingLevel.HEADING_1 }),
          new Paragraph(sections.methods ?? ""),
          new Paragraph({ text: "Results", heading: HeadingLevel.HEADING_1 }),
          new Paragraph(sections.results ?? ""),
          new Paragraph({ text: "Discussion", heading: HeadingLevel.HEADING_1 }),
          new Paragraph(sections.discussion ?? ""),
          sections.limitations
            ? new Paragraph({ text: "Limitations", heading: HeadingLevel.HEADING_1 })
            : new Paragraph({ text: "" }),
          sections.limitations ? new Paragraph(sections.limitations) : new Paragraph({ text: "" }),
        ],
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  return buffer.toString("base64");
}

export async function renderPdfBase64(
  draft: PaperDraft,
  template: string = "article"
): Promise<string> {
  const sections = draft.sections;
  const meta = draft.metadata;
  const doc = new PDFDocument({
    size: "LETTER",
    margin: 72,
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const fontSize =
    template === "ieee" ? 10 : template === "acl" ? 11 : template === "neurips" ? 11 : 12;
  doc.fontSize(fontSize + 6).text(meta.title || "Untitled");
  doc.moveDown(0.5);
  doc.fontSize(fontSize).text((meta.authors ?? []).join(", ") || "Anonymous");
  doc.moveDown(1);
  const addSection = (title: string, text?: string) => {
    doc.fontSize(fontSize + 2).text(title, { underline: true });
    doc.moveDown(0.25);
    doc.fontSize(fontSize).text((text ?? "").trim() || "TODO");
    doc.moveDown(1);
  };
  addSection("Abstract", sections.abstract);
  addSection("Introduction", sections.introduction);
  addSection("Methods", sections.methods);
  addSection("Results", sections.results);
  addSection("Discussion", sections.discussion);
  if (sections.limitations) addSection("Limitations", sections.limitations);
  doc.end();
  const buffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
  return buffer.toString("base64");
}

export async function renderPdfBase64FromEditor(
  draft: PaperDraft,
  editorSections: {
    key: "abstract" | "introduction" | "methods" | "results" | "discussion";
    title?: string;
    content?: string;
    images?: { id: string; name: string; dataUrl: string }[];
    order?: string[];
  }[],
  template: string = "article"
): Promise<string> {
  const meta = draft.metadata;
  const doc = new PDFDocument({
    size: "LETTER",
    margin: template === "ieee" ? 54 : 72,
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const fontSize =
    template === "ieee"
      ? 10
      : template === "acl"
      ? 11
      : template === "neurips"
      ? 11
      : template === "acm"
      ? 10.5
      : 12;
  doc.fontSize(fontSize + 6).text(meta.title || "Untitled");
  doc.moveDown(0.5);
  doc.fontSize(fontSize).text((meta.authors ?? []).join(", ") || "Anonymous");
  doc.moveDown(1);

  const imageBufferFromDataUrl = (dataUrl: string): Buffer | null => {
    const match = dataUrl.match(/^data:(image\/\w+);base64,(.+)$/);
    if (!match) return null;
    return Buffer.from(match[2], "base64");
  };

  const addSection = async (
    title: string,
    section: { content?: string; images?: { id: string; name: string; dataUrl: string }[]; order?: string[] }
  ) => {
    doc.fontSize(fontSize + 2).text(title, { underline: true });
    doc.moveDown(0.25);
    const order = section.order && section.order.length > 0 ? section.order : ["text"];
    for (const blockId of order) {
      if (blockId === "text") {
        doc.fontSize(fontSize).text((section.content ?? "").trim() || "TODO");
        doc.moveDown(0.5);
        continue;
      }
      const img = section.images?.find((i) => i.id === blockId);
      if (!img) continue;
      const buffer = imageBufferFromDataUrl(img.dataUrl);
      if (!buffer) continue;
      try {
        doc.image(buffer, { fit: [450, 300], align: "center" });
        doc.moveDown(0.25);
        doc.fontSize(fontSize - 1).text(`Figure: ${img.name}`, { align: "center" });
        doc.moveDown(0.5);
      } catch {
        // Skip invalid image
      }
    }
    doc.moveDown(0.75);
  };

  for (const section of editorSections) {
    const label = section.title ?? section.key;
    // eslint-disable-next-line no-await-in-loop
    await addSection(label, section);
  }

  doc.end();
  const buffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
  return buffer.toString("base64");
}

export async function buildPaperExports(draft: PaperDraft): Promise<PaperExport> {
  const latex = renderLatex(draft);
  const docxBase64 = await renderDocxBase64(draft);
  return { latex, docxBase64 };
}

export function mapArtifactsIntoSections(
  draft: PaperDraft,
  artifacts: ArtifactResult[]
): PaperDraft {
  const grouped = groupArtifactsBySection(artifacts, draft.domain);
  return { ...draft, artifacts };
}
