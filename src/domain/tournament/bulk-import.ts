import { parseRoster } from "./model";

export function parseTeams(text: string) {
  return text.trim().split(/\r?\n\s*\r?\n/).filter((block) => block.trim()).map((block) => {
    const [heading, ...lines] = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const name = heading.replace(/^\[(.+)\]$/, "$1").replace(/^(?:#{1,3}\s+|(?:time|equipe)\s*:\s*)/i, "").trim();
    const players = parseRoster(lines.join("\n")).map((player, index) => ({
      ...player, position: index === 0 ? "GK" as const : player.position,
    }));
    return { name, players };
  });
}
