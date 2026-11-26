import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Tables } from "@/integrations/supabase/types";

export type Building = Tables<"buildings">;

export const useBuildings = () => {
  return useQuery({
    queryKey: ["buildings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buildings")
        .select("*")
        .order("code", { ascending: true });

      if (error) throw error;
      return data as Building[];
    },
  });
};

export const useBuildingStats = () => {
  return useQuery({
    queryKey: ["building-stats"],
    queryFn: async () => {
      // Get total count
      const { count: totalCount, error: totalError } = await supabase
        .from("buildings")
        .select("*", { count: "exact", head: true });

      if (totalError) throw totalError;

      // Get active/inactive counts
      const { data: statusData, error: statusError } = await supabase
        .from("buildings")
        .select("is_active");

      if (statusError) throw statusError;

      const active = statusData?.filter(b => b.is_active).length || 0;
      const inactive = statusData?.filter(b => !b.is_active).length || 0;

      // Get total assistance count
      const { count: assistanceCount, error: assistanceError } = await supabase
        .from("assistances")
        .select("*", { count: "exact", head: true });

      if (assistanceError) throw assistanceError;

      return {
        total: totalCount || 0,
        active,
        inactive,
        totalAssistances: assistanceCount || 0,
      };
    },
  });
};

export const useCreateBuilding = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (building: Partial<Omit<Building, "id" | "created_at" | "updated_at">> & { code: string; name: string; is_active: boolean }) => {
      const { data, error } = await supabase
        .from("buildings")
        .insert(building)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["buildings"] });
      queryClient.invalidateQueries({ queryKey: ["building-stats"] });
    },
  });
};

export const useUpdateBuilding = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Building> & { id: string }) => {
      const { data, error } = await supabase
        .from("buildings")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["buildings"] });
      queryClient.invalidateQueries({ queryKey: ["building-stats"] });
      queryClient.invalidateQueries({ queryKey: ["building-dependencies"] });
    },
  });
};

export const useDeleteBuilding = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error, status } = await supabase
        .from("buildings")
        .delete()
        .eq("id", id)
        .select("id");

      if (error?.code === "23503") {
        throw new Error("Há registos associados que impedem a eliminação. Consulte o impacto atualizado. Pode desativar o edifício para preservar o histórico.");
      }
      if (status === 401 || status === 403 || error?.code === "42501") {
        throw new Error("É necessária uma sessão com permissões de administração para eliminar o edifício.");
      }
      if (error) {
        throw new Error("Não foi possível confirmar a eliminação. Atualize a lista de edifícios antes de tentar novamente.");
      }
      if (data?.length !== 1 || data[0].id !== id) {
        throw new Error("A eliminação não foi confirmada. O edifício pode já ter sido eliminado ou a sua conta pode não ter permissão.");
      }
    },
    onSuccess: () => {
      // A eliminação em cascata também altera listas, detalhes e indicadores de outros módulos.
      void queryClient.invalidateQueries();
    },
    onError: (_error, id) => {
      queryClient.invalidateQueries({ queryKey: ["buildings"] });
      queryClient.invalidateQueries({ queryKey: ["building-dependencies", id] });
    },
  });
};

export const useBuilding = (id: string) => {
  return useQuery({
    queryKey: ["building", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buildings")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as Building | null;
    },
    enabled: !!id,
  });
};
