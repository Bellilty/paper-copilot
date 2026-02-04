import { NextResponse } from "next/server";
import { z } from "zod";
import { paperSectionInputsSchema } from "@/lib/schema/paperBuilderSchema";
import {
  buildPaperDraft,
  renderDocxBase64,
  renderLatex,
  renderPdfBase64,
  renderPdfBase64FromEditor,
} from "@/lib/pipeline/paperDraft";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const editorSectionsSchema = z
      .array(
        z.object({
          id: z.string(),
          key: z.enum(["abstract", "introduction", "methods", "results", "discussion"]),
          title: z.string().optional(),
          content: z.string().optional(),
          images: z
            .array(z.object({ id: z.string(), name: z.string(), dataUrl: z.string() }))
            .optional(),
          order: z.array(z.string()).optional(),
        })
      )
      .optional();
    const editorParsed = editorSectionsSchema.safeParse(body.editorSections);
    const sectionsOverride =
      editorParsed.success && editorParsed.data
        ? editorParsed.data.reduce(
            (acc, section) => {
              acc[section.key] = section.content ?? "";
              return acc;
            },
            {
              abstract: "",
              introduction: "",
              methods: "",
              results: "",
              discussion: "",
            }
          )
        : null;
    const parsed = paperSectionInputsSchema.safeParse({
      metadata: body.metadata,
      sections: sectionsOverride ?? body.sections,
      domain: body.domain ?? "other",
      inputType: body.inputType ?? "method",
      allowInference: false,
      artifacts: [],
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const draft = buildPaperDraft(parsed.data, []);
    const template = body.template ?? "article";
    const latex = renderLatex(draft, template);
    const docxBase64 = await renderDocxBase64(draft);
    const pdfBase64 =
      editorParsed.success && editorParsed.data
        ? await renderPdfBase64FromEditor(draft, editorParsed.data, template)
        : await renderPdfBase64(draft, template);
    const exports = { latex, docxBase64, pdfBase64 };
    return NextResponse.json({ draft, exports });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Export failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
