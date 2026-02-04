import { NextResponse } from "next/server";
import mammoth from "mammoth";
import pdf from "pdf-parse";

export const runtime = "nodejs";

function getExtension(name: string): string {
  const parts = name.split(".");
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "";
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "Missing file." }, { status: 400 });
    }
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const name = "name" in file ? String((file as any).name ?? "") : "";
    const ext = getExtension(name);
    const type = (file as any).type ?? "";

    if (type.includes("pdf") || ext === "pdf") {
      const data = await pdf(buffer);
      return NextResponse.json({ text: data.text ?? "" });
    }
    if (
      type.includes("word") ||
      ext === "docx" ||
      ext === "doc" ||
      type.includes("officedocument")
    ) {
      const data = await mammoth.extractRawText({ buffer });
      return NextResponse.json({ text: data.value ?? "" });
    }
    const text = buffer.toString("utf-8");
    return NextResponse.json({ text });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
