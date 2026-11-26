import { describe, expect, mock, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createClient } from "@supabase/supabase-js";

const buildingId = "00000000-0000-4000-8000-000000000132";
const request = mock(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json([]));
const fixture = createClient("http://fixture.invalid", "fixture", {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: request },
});
mock.module("@/integrations/supabase/client", () => ({ supabase: fixture }));
const { useDeleteBuilding } = await import("../hooks/useBuildings");
const { useBuildingDependencies } = await import("../hooks/useBuildingDependencies");

function setup() {
  const client = new QueryClient();
  let remove: ReturnType<typeof useDeleteBuilding>;
  function Probe() {
    useBuildingDependencies(buildingId);
    remove = useDeleteBuilding();
    return null;
  }
  renderToString(createElement(QueryClientProvider, { client }, createElement(Probe)));
  const preview = client.getQueryCache().find({ queryKey: ["building-dependencies", buildingId] })!;
  return { preview: () => preview.fetch(), remove: () => remove.mutateAsync(buildingId) };
}

function counts(changes: Record<string, number>) {
  const tables = [
    "assistances", "open_assistances", "assembly_items", "condominium_contacts",
    "building_fractions", "building_administrators", "assemblies", "assembly_action_items",
    "building_inspections", "inspection_alerts_log", "building_insurances", "key_handovers",
    "building_documents", "email_pendencies", "knowledge_articles", "insurance_claims",
  ];
  return Object.fromEntries(tables.map(table => [table, [{ count: changes[table] ?? 0 }]]));
}

describe("eliminação de edifícios", () => {
  test("contactos, artigos e sinistros contam mesmo sem assistências ou atas", async () => {
    const data = counts({ condominium_contacts: 1, knowledge_articles: 5, insurance_claims: 1 });
    request.mockImplementation(async () => Response.json(data));
    expect(await setup().preview()).toEqual({
      deleted: [{ count: 1, label: "contacto de condómino" }],
      preserved: [{ count: 5, label: "artigos de conhecimento" }],
      blockers: [{ count: 1, label: "sinistro" }],
      hasHistory: true,
    });
  });

  test("uma contagem incompleta falha em vez de autorizar a eliminação", async () => {
    const data = counts({});
    delete data.insurance_claims;
    request.mockImplementation(async () => Response.json(data));
    await expect(setup().preview()).rejects.toThrow("incompleta");
  });

  test("uma resposta HTTP bem sucedida com zero linhas não confirma a eliminação", async () => {
    request.mockImplementation(async () => Response.json([]));
    await expect(setup().remove()).rejects.toThrow("não foi confirmada");
  });

  test("um bloqueio de integridade surgido após a pré-visualização mantém o erro", async () => {
    request.mockImplementation(async () => Response.json({ code: "23503", message: "fixture" }, { status: 409 }));
    await expect(setup().remove()).rejects.toThrow("impedem a eliminação");
  });

  test("confirma apenas o identificador do edifício pedido", async () => {
    request.mockImplementation(async () => Response.json([{ id: "outro" }]));
    await expect(setup().remove()).rejects.toThrow("não foi confirmada");
    request.mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.method).toBe("DELETE");
      expect(url.searchParams.get("id")).toBe(`eq.${buildingId}`);
      expect(url.searchParams.get("select")).toBe("id");
      return Response.json([{ id: buildingId }]);
    });
    await expect(setup().remove()).resolves.toBeUndefined();
  });
});
