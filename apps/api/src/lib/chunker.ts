export function chunkText(text: string, maxLength = 420, overlap = 80): string[] {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (next.length <= maxLength) {
      current = next;
      continue;
    }

    if (current) {
      chunks.push(current);
    }

    if (paragraph.length <= maxLength) {
      current = paragraph.slice(Math.max(0, paragraph.length - overlap));
      if (current !== paragraph) {
        chunks.push(paragraph);
      }
      continue;
    }

    for (let start = 0; start < paragraph.length; start += maxLength - overlap) {
      chunks.push(paragraph.slice(start, start + maxLength));
    }
    current = "";
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
