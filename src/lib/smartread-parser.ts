import { SMARTREAD_NOT_FOUND_MARKER } from "./langflow-config";

export interface GlossaryItem {
  term: string;
  definition: string;
}

export type ParsedSmartReadResponse =
  | {
      kind: "not_found";
      message: string;
      rawText: string;
    }
  | {
      kind: "structured_3part";
      intiUtama: string;
      poinKunci: string[];
      istilah: GlossaryItem[];
      isComplete: boolean;
      rawText: string;
    }
  | {
      kind: "followup_freeform";
      body: string;
      istilah: GlossaryItem[];
      rawText: string;
    };

const SECTION_1_RE =
  /^\s*(?:#{1,4}\s*|\*\*\s*)?(?:1\.\s*)?Inti\s+Utama(?:\s*\*\*)?\s*:?\s*$/im;
const SECTION_2_RE =
  /^\s*(?:#{1,4}\s*|\*\*\s*)?(?:2\.\s*)?Poin\s+Kunci(?:\s*\*\*)?\s*:?\s*$/im;
const SECTION_3_RE =
  /^\s*(?:#{1,4}\s*|\*\*\s*)?(?:3\.\s*)?Penjelasan\s+Singkat\s+Istilah(?:\s*\*\*)?\s*:?\s*$/im;

function cleanBulletPrefix(line: string): string {
  return line
    .replace(/^\s*(?:[-*•]+|\d+[.)])\s+/, "")
    .trim();
}

export function parseGlossaryLines(block: string): GlossaryItem[] {
  const items: GlossaryItem[] = [];
  const lines = block.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = cleanBulletPrefix(rawLine);
    if (!line) continue;

    // Matches: **[Term]**: definition  OR  **Term**: definition  OR  **Term:** definition
    const boldColonMatch = line.match(
      /^\*\*\[?([^\]*]+?)\]?(?::)?\*\*\s*:?\s*(?:[-—–]\s*)?(.+)$/
    );
    if (boldColonMatch) {
      const term = boldColonMatch[1].replace(/:$/, "").trim();
      const definition = boldColonMatch[2].trim();
      if (term && definition) {
        items.push({ term, definition });
        continue;
      }
    }

    // Fallback matches: [Term]: definition  OR  Term: definition
    const plainColonMatch = line.match(/^\[?([^:\]]{2,60})\]?\s*:\s+(.+)$/);
    if (plainColonMatch) {
      const term = plainColonMatch[1].trim();
      const definition = plainColonMatch[2].trim();
      if (term && definition) {
        items.push({ term, definition });
      }
    }
  }

  return items;
}

function parseBulletPoints(block: string): string[] {
  const lines = block.split(/\r?\n/);
  const points: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (/^(?:[-*•]+|\d+[.)])\s+/.test(trimmed)) {
      points.push(cleanBulletPrefix(trimmed));
    } else if (points.length > 0) {
      // Continuation line of the previous bullet point
      points[points.length - 1] = `${points[points.length - 1]} ${trimmed}`;
    } else {
      points.push(trimmed);
    }
  }

  return points.filter(Boolean);
}

export function parseSmartReadResponse(rawText: string): ParsedSmartReadResponse {
  const normalized = rawText.trim();

  if (!normalized) {
    return {
      kind: "followup_freeform",
      body: "",
      istilah: [],
      rawText,
    };
  }

  if (normalized.includes(SMARTREAD_NOT_FOUND_MARKER)) {
    return {
      kind: "not_found",
      message: normalized,
      rawText,
    };
  }

  const m1 = SECTION_1_RE.exec(normalized);
  const m2 = SECTION_2_RE.exec(normalized);
  const m3 = SECTION_3_RE.exec(normalized);

  if (m1 || m2 || m3) {
    const markers = [
      m1 ? { key: "s1" as const, index: m1.index, end: m1.index + m1[0].length } : null,
      m2 ? { key: "s2" as const, index: m2.index, end: m2.index + m2[0].length } : null,
      m3 ? { key: "s3" as const, index: m3.index, end: m3.index + m3[0].length } : null,
    ]
      .filter((m): m is NonNullable<typeof m> => m !== null)
      .sort((a, b) => a.index - b.index);

    const sliceFor = (key: "s1" | "s2" | "s3"): string => {
      const idx = markers.findIndex((m) => m.key === key);
      if (idx === -1) return "";
      const start = markers[idx].end;
      const next = markers[idx + 1]?.index ?? normalized.length;
      return normalized.slice(start, next).trim();
    };

    const s1Text = sliceFor("s1")
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-*•]\s+/, "").trim())
      .filter(Boolean)
      .join(" ");

    const s2Text = sliceFor("s2");
    const s3Text = sliceFor("s3");

    const poinKunci = s2Text ? parseBulletPoints(s2Text) : [];
    const istilah = s3Text ? parseGlossaryLines(s3Text) : [];

    return {
      kind: "structured_3part",
      intiUtama: s1Text,
      poinKunci,
      istilah,
      isComplete: Boolean(m1 && m2 && m3),
      rawText,
    };
  }

  return {
    kind: "followup_freeform",
    body: normalized,
    istilah: [],
    rawText,
  };
}
