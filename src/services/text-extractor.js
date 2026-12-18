export async function extractResumeText(file) {
  try {
    if (file.mimetype === "application/pdf") {
      const pdf = await import("pdf-parse");
      const result = await pdf.default(file.buffer);
      return result.text || "";
    }
    if (file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return result.value || "";
    }
  } catch (error) {
    return "";
  }
  return "";
}
