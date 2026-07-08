// Paleta de cores das etapas do Kanban (chave `cor` na tabela kanban_etapas).
export interface EtapaStyle {
  border: string;
  bg: string;
  badge: string;
  dragOver: string;
  dot: string;
}

export const ETAPA_STYLES: Record<string, EtapaStyle> = {
  blue:    { border: "border-t-blue-500",    bg: "bg-blue-50/50",    badge: "bg-blue-100 text-blue-700",       dragOver: "bg-blue-50",    dot: "bg-blue-500" },
  amber:   { border: "border-t-amber-500",   bg: "bg-amber-50/50",   badge: "bg-amber-100 text-amber-700",     dragOver: "bg-amber-50",   dot: "bg-amber-500" },
  purple:  { border: "border-t-purple-500",  bg: "bg-purple-50/50",  badge: "bg-purple-100 text-purple-700",   dragOver: "bg-purple-50",  dot: "bg-purple-500" },
  emerald: { border: "border-t-emerald-500", bg: "bg-emerald-50/50", badge: "bg-emerald-100 text-emerald-700", dragOver: "bg-emerald-50", dot: "bg-emerald-500" },
  red:     { border: "border-t-red-500",     bg: "bg-red-50/50",     badge: "bg-red-100 text-red-700",         dragOver: "bg-red-50",     dot: "bg-red-500" },
  teal:    { border: "border-t-teal-500",    bg: "bg-teal-50/50",    badge: "bg-teal-100 text-teal-700",       dragOver: "bg-teal-50",    dot: "bg-teal-500" },
  pink:    { border: "border-t-pink-500",    bg: "bg-pink-50/50",    badge: "bg-pink-100 text-pink-700",       dragOver: "bg-pink-50",    dot: "bg-pink-500" },
  orange:  { border: "border-t-orange-500",  bg: "bg-orange-50/50",  badge: "bg-orange-100 text-orange-700",   dragOver: "bg-orange-50",  dot: "bg-orange-500" },
  indigo:  { border: "border-t-indigo-500",  bg: "bg-indigo-50/50",  badge: "bg-indigo-100 text-indigo-700",   dragOver: "bg-indigo-50",  dot: "bg-indigo-500" },
  slate:   { border: "border-t-slate-400",   bg: "bg-slate-50/50",   badge: "bg-slate-100 text-slate-700",     dragOver: "bg-slate-50",   dot: "bg-slate-400" },
};

export const ETAPA_CORES = Object.keys(ETAPA_STYLES);

export function etapaStyle(cor: string | null | undefined): EtapaStyle {
  return ETAPA_STYLES[cor || "slate"] || ETAPA_STYLES.slate;
}
