/**
 * Strips markdown syntax from a string, returning plain text.
 * Used for card previews where rendered markdown would look messy.
 */
export function stripMarkdown(text: string): string {
  return (
    text
      // Remove code blocks (``` ... ```)
      .replace(/```[\s\S]*?```/g, "")
      // Remove inline code
      .replace(/`([^`]+)`/g, "$1")
      // Remove images
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      // Remove links, keep text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      // Remove headings
      .replace(/^#{1,6}\s+/gm, "")
      // Remove bold/italic (** or __ or * or _)
      .replace(/(\*{1,3}|_{1,3})(.*?)\1/g, "$2")
      // Remove strikethrough
      .replace(/~~(.*?)~~/g, "$1")
      // Remove blockquotes
      .replace(/^>\s+/gm, "")
      // Remove horizontal rules
      .replace(/^[-*_]{3,}\s*$/gm, "")
      // Remove unordered list markers
      .replace(/^\s*[-*+]\s+/gm, "")
      // Remove ordered list markers
      .replace(/^\s*\d+\.\s+/gm, "")
      // Collapse multiple newlines
      .replace(/\n{2,}/g, " ")
      // Replace remaining newlines with spaces
      .replace(/\n/g, " ")
      // Collapse multiple spaces
      .replace(/\s{2,}/g, " ")
      .trim()
  );
}
