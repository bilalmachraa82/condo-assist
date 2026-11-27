import { useRef, useState, type FormEvent } from "react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBuildingDependencies, type BuildingDependencies } from "@/hooks/useBuildingDependencies";
import { useDeleteBuilding, useUpdateBuilding, type Building } from "@/hooks/useBuildings";
import { useToast } from "@/hooks/use-toast";
import { formatBuildingLabel, normalizeBuildingCode } from "@/utils/buildingDisplay";

function ImpactList({ title, items }: { title: string; items: BuildingDependencies["deleted"] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="list-disc pl-5">
        {items.map(({ label, count }) => <li key={label}>{count} {label}</li>)}
      </ul>
    </div>
  );
}

export function BuildingDeleteDialog({ building, onClose }: { building: Building; onClose: () => void }) {
  const [confirmation, setConfirmation] = useState("");
  const [confirmationRequested, setConfirmationRequested] = useState(false);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const [actionError, setActionError] = useState("");
  const preview = useBuildingDependencies(building.id);
  const remove = useDeleteBuilding();
  const update = useUpdateBuilding();
  const { toast } = useToast();

  const impact = preview.isSuccess && preview.fetchStatus === "idle" ? preview.data : undefined;
  const busy = remove.isPending || update.isPending;
  const code = normalizeBuildingCode(building.code);
  const expected = code || building.name.trim() || "ELIMINAR";
  const entered = code ? normalizeBuildingCode(confirmation) : confirmation.trim();
  const matches = entered === expected;
  const canSubmit = !!impact && !impact.blockers.length && !busy;
  const showConfirmationHint = confirmationRequested && !matches;

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    if (impact.hasHistory && !matches) {
      setConfirmationRequested(true);
      confirmationInput.current?.focus();
      confirmationInput.current?.select();
      return;
    }
    setActionError("");
    try {
      await remove.mutateAsync(building.id);
      toast({ title: "Edifício eliminado", description: formatBuildingLabel(building) });
      onClose();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Não foi possível confirmar a eliminação.");
    }
  }

  async function handleDeactivate() {
    if (busy) return;
    setActionError("");
    try {
      await update.mutateAsync({ id: building.id, is_active: false });
      toast({ title: "Edifício desativado", description: "O histórico foi preservado. Pode reativar mais tarde." });
      onClose();
    } catch {
      setActionError("Não foi possível desativar o edifício. Verifique a ligação e as suas permissões.");
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <AlertDialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{building.is_active ? "Eliminar ou desativar edifício" : "Eliminar edifício"}</AlertDialogTitle>
          <AlertDialogDescription>{formatBuildingLabel(building)}</AlertDialogDescription>
        </AlertDialogHeader>

        {preview.isFetching ? (
          <p role="status" className="text-sm">A verificar os registos associados…</p>
        ) : !impact ? (
          <div className="space-y-2 text-sm">
            <p role="alert">Não foi possível verificar os registos associados. A eliminação está bloqueada até concluir a verificação.</p>
            <Button variant="outline" onClick={() => void preview.refetch()} disabled={busy}>Voltar a verificar</Button>
          </div>
        ) : impact.blockers.length > 0 ? (
          <div role="alert" className="space-y-2 rounded-md border p-3 text-sm">
            <ImpactList title="Estes registos impedem a eliminação do edifício" items={impact.blockers} />
            <p>Os sinistros arquivados também impedem a eliminação.</p>
            {building.is_active && <p>Pode desativar o edifício e preservar o histórico.</p>}
          </div>
        ) : (
          <form id="building-delete-form" onSubmit={handleDelete} className="space-y-3 text-sm">
            <p className="font-medium text-destructive">A eliminação do edifício é irreversível.</p>
            {impact.deleted.length > 0 && (
              <>
                <ImpactList title="Registos que serão apagados com o edifício" items={impact.deleted} />
                <p className="text-muted-foreground">A eliminação pode abranger outros registos ligados a estes, como fotos e eventos das assistências.</p>
              </>
            )}
            <ImpactList title="Registos preservados, sem ligação ao edifício" items={impact.preserved} />
            {impact.hasHistory ? (
              <div className="space-y-1">
                <label htmlFor="building-delete-confirmation" className="font-medium">
                  Para confirmar, escreva <strong>{expected}</strong>
                </label>
                <Input
                  id="building-delete-confirmation"
                  ref={confirmationInput}
                  placeholder={code ? "Escreva o código do edifício" : "Escreva o texto indicado acima"}
                  autoComplete="off"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  disabled={busy}
                  aria-invalid={showConfirmationHint}
                  aria-describedby={showConfirmationHint ? "building-delete-hint" : undefined}
                />
                {showConfirmationHint && (
                  <p id="building-delete-hint" role="alert" className="text-destructive">
                    Escreva <strong>{expected}</strong> nesta caixa e carregue em «Eliminar permanentemente».
                  </p>
                )}
              </div>
            ) : <p>Não foram encontrados registos associados.</p>}
          </form>
        )}

        {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
        <AlertDialogFooter className="flex-col sm:flex-col sm:space-x-0 gap-2">
          {building.is_active && (
            <Button onClick={handleDeactivate} disabled={busy}>
              {update.isPending ? "A desativar…" : "Desativar e preservar histórico"}
            </Button>
          )}
          <Button type="submit" form="building-delete-form" variant="destructive" disabled={!canSubmit}>
            {remove.isPending ? "A eliminar…" : "Eliminar permanentemente"}
          </Button>
          <AlertDialogCancel className="mt-0" disabled={busy}>Cancelar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
