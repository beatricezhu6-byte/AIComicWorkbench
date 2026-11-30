import { NextResponse } from "next/server";
import { extractTextFromFile } from "@/lib/import-utils";
import { getUserIdFromRequest } from "@/lib/get-user-id";

export const maxDuration = 60;
const MAX_SIZE = 20 * 1024 * 1024;

export async function POST(request: Request) {
  getUserIdFromRequest(request);
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "请选择要上传的剧本文件" }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "文件不能超过 20 MB" }, { status: 413 });
  }

  try {
    const text = await extractTextFromFile(Buffer.from(await file.arrayBuffer()), file.name);
    if (!text.trim()) {
      return NextResponse.json({ error: "文件内容为空，请更换文件" }, { status: 400 });
    }
    return NextResponse.json({ text, charCount: text.length, fileName: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : "文件解析失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
