import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CLOSED_ASSISTANCE_STATUSES } from "@/utils/constants";

interface DependencyCount {
  label: string;
  count: number;
}

export interface BuildingDependencies {
  deleted: DependencyCount[];
  preserved: DependencyCount[];
  blockers: DependencyCount[];
  hasHistory: boolean;
}

// These are the direct foreign keys to buildings. The nested counts use the
// session's existing row policies and share one PostgreSQL statement snapshot.
const impactQuery = `
  assistances(count),
  open_assistances:assistances(count),
  assembly_items(count),
  condominium_contacts(count),
  building_fractions(count),
  building_administrators(count),
  assemblies(count),
  assembly_action_items(count),
  building_inspections(count),
  inspection_alerts_log(count),
  building_insurances(count),
  key_handovers(count),
  building_documents(count),
  email_pendencies(count),
  knowledge_articles(count),
  insurance_claims(count)
`;

function exactCount(rows: { count: number }[]): number {
  const count = rows?.[0]?.count;
  if (rows?.length !== 1 || !Number.isSafeInteger(count) || count < 0) {
    throw new Error("A contagem de registos associados ao edifício está incompleta.");
  }
  return count;
}

function entry(rows: { count: number }[], singular: string, plural: string): DependencyCount {
  const count = exactCount(rows);
  return { count, label: count === 1 ? singular : plural };
}

export function useBuildingDependencies(buildingId: string | undefined) {
  return useQuery({
    queryKey: ["building-dependencies", buildingId],
    enabled: !!buildingId,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
    queryFn: async ({ signal }): Promise<BuildingDependencies> => {
      if (!buildingId) throw new Error("Selecione um edifício.");

      const { data, error } = await supabase.from("buildings")
        .select(impactQuery)
        .eq("id", buildingId)
        .not("open_assistances.status", "in", `(${CLOSED_ASSISTANCE_STATUSES.join(",")})`)
        .abortSignal(signal)
        .single();
      if (error) throw error;

      const assistances = entry(data.assistances, "assistência", "assistências");
      const open = exactCount(data.open_assistances);
      if (open > 0) assistances.label += ` (${open} em aberto)`;

      const deleted = [
        assistances,
        entry(data.assembly_items, "assunto de ata", "assuntos de atas"),
        entry(data.condominium_contacts, "contacto de condómino", "contactos de condóminos"),
        entry(data.building_fractions, "fração", "frações"),
        entry(data.building_administrators, "administrador do edifício", "administradores do edifício"),
        entry(data.assemblies, "assembleia", "assembleias"),
        entry(data.assembly_action_items, "tarefa de assembleia", "tarefas de assembleia"),
        entry(data.building_inspections, "inspeção ou manutenção", "inspeções ou manutenções"),
        entry(data.inspection_alerts_log, "alerta de inspeção", "alertas de inspeção"),
        entry(data.building_insurances, "apólice de seguro", "apólices de seguro"),
        entry(data.key_handovers, "movimento de chaves", "movimentos de chaves"),
        entry(data.building_documents, "registo de documento", "registos de documentos"),
        entry(data.email_pendencies, "pendência de email", "pendências de email"),
      ].filter(({ count }) => count > 0);
      const preserved = [entry(data.knowledge_articles, "artigo de conhecimento", "artigos de conhecimento")]
        .filter(({ count }) => count > 0);
      const blockers = [entry(data.insurance_claims, "sinistro", "sinistros")]
        .filter(({ count }) => count > 0);

      return { deleted, preserved, blockers, hasHistory: !!(deleted.length || preserved.length || blockers.length) };
    },
  });
}
