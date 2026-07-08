import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePropostas, useUpdatePropostaStatus, useDeleteProposta } from "@/hooks/usePropostas";
import { useAgendaEvents } from "@/hooks/useGoogleCalendar";
import { useAtividades } from "@/hooks/useAtividades";
import {
  useKanbanEtapas,
  useCreateEtapa,
  useUpdateEtapa,
  useDeleteEtapa,
  useReorderEtapas,
  type KanbanEtapa,
} from "@/hooks/useKanbanEtapas";
import { etapaStyle, ETAPA_CORES } from "@/lib/etapaStyles";
import { formatWhatsAppUrl } from "@/lib/whatsapp";
import { type PropostaDB } from "@/types/proposta";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { useToast } from "@/hooks/use-toast";
import { Trash2, MessageCircle, Calendar, FilePlus, Eye, Search, Link2, Pencil, Plus, GripVertical } from "lucide-react";

const DELETE_ZONE_ID = "__DELETE__";

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export default function Kanban() {
  const navigate = useNavigate();
  const { data: propostas = [], isLoading } = usePropostas();
  const { data: etapas = [], isLoading: loadingEtapas } = useKanbanEtapas();
  const { data: agendaEvents = [] } = useAgendaEvents();
  const updateStatus = useUpdatePropostaStatus();
  const deleteProposta = useDeleteProposta();
  const createEtapa = useCreateEtapa();
  const updateEtapa = useUpdateEtapa();
  const deleteEtapa = useDeleteEtapa();
  const reorderEtapas = useReorderEtapas();
  const { toast } = useToast();
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const [selectedProposta, setSelectedProposta] = useState<PropostaDB | null>(null);
  const { data: atividades = [] } = useAtividades(selectedProposta?.id);
  const [deleteTarget, setDeleteTarget] = useState<PropostaDB | null>(null);
  const [busca, setBusca] = useState("");

  // Dialogs de etapa
  const [etapaDialog, setEtapaDialog] = useState<{ mode: "create" | "edit"; etapa?: KanbanEtapa } | null>(null);
  const [etapaNome, setEtapaNome] = useState("");
  const [etapaCor, setEtapaCor] = useState("slate");
  const [etapaDelete, setEtapaDelete] = useState<KanbanEtapa | null>(null);

  const pendingAgendaEvents = agendaEvents.filter((e) => e.status === "pendente");

  const propostasFiltradas = useMemo(() => {
    if (!busca.trim()) return propostas;
    const lower = busca.toLowerCase();
    return propostas.filter(
      (p) =>
        p.cliente_nome.toLowerCase().includes(lower) ||
        (p.cliente_empresa?.toLowerCase() || "").includes(lower),
    );
  }, [propostas, busca]);

  const isPropostaVazia = (p: PropostaDB) => {
    return (!p.proposta_servicos || p.proposta_servicos.length === 0) && p.valor_total === 0;
  };

  const handleCopyLink = (p: PropostaDB) => {
    if (!p.public_token) {
      toast({ title: "Link não disponível para esta proposta" });
      return;
    }
    navigator.clipboard.writeText(`${window.location.origin}/p/${p.public_token}`);
    toast({ title: "Link copiado!" });
  };

  const handleCriarProposta = (p: PropostaDB) => {
    const params = new URLSearchParams({
      cliente: p.cliente_nome,
      empresa: p.cliente_empresa || "",
      whatsapp: p.cliente_whatsapp || "",
      propostaId: p.id,
    });
    navigate(`/nova-proposta?${params.toString()}`);
  };

  const handleDragStart = (start: { type?: string }) => {
    if (start.type !== "COLUMN") setIsDraggingCard(true);
  };

  const handleDragEnd = async (result: DropResult) => {
    setIsDraggingCard(false);
    if (!result.destination) return;

    // Reordenação de colunas (etapas)
    if (result.type === "COLUMN") {
      const from = result.source.index;
      const to = result.destination.index;
      if (from === to) return;
      const reordered = [...etapas];
      const [moved] = reordered.splice(from, 1);
      reordered.splice(to, 0, moved);
      try {
        await reorderEtapas.mutateAsync(reordered.map((e) => e.id));
      } catch {
        toast({ title: "Erro ao reordenar etapas", variant: "destructive" });
      }
      return;
    }

    // Movimentação de cards
    const destinationId = result.destination.droppableId;
    const propostaId = result.draggableId;

    if (destinationId === DELETE_ZONE_ID) {
      const proposta = propostas.find((p) => p.id === propostaId);
      if (proposta) setDeleteTarget(proposta);
      return;
    }

    if (destinationId === result.source.droppableId) return;
    try {
      await updateStatus.mutateAsync({ id: propostaId, status: destinationId });
    } catch {
      toast({ title: "Erro ao mover proposta", variant: "destructive" });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProposta.mutateAsync(deleteTarget.id);
      toast({ title: "Proposta apagada!" });
    } catch {
      toast({ title: "Erro ao apagar", variant: "destructive" });
    } finally {
      setDeleteTarget(null);
    }
  };

  const openCreateEtapa = () => {
    setEtapaNome("");
    setEtapaCor(ETAPA_CORES.find((c) => !etapas.some((e) => e.cor === c)) || "slate");
    setEtapaDialog({ mode: "create" });
  };

  const openEditEtapa = (etapa: KanbanEtapa) => {
    setEtapaNome(etapa.nome);
    setEtapaCor(etapa.cor);
    setEtapaDialog({ mode: "edit", etapa });
  };

  const handleSaveEtapa = async () => {
    const nome = etapaNome.trim();
    if (!nome) {
      toast({ title: "Dê um nome para a etapa", variant: "destructive" });
      return;
    }
    try {
      if (etapaDialog?.mode === "edit" && etapaDialog.etapa) {
        await updateEtapa.mutateAsync({ id: etapaDialog.etapa.id, nome, cor: etapaCor });
        toast({ title: "Etapa atualizada!" });
      } else {
        await createEtapa.mutateAsync({ nome, cor: etapaCor, ordem: etapas.length });
        toast({ title: "Etapa criada!" });
      }
      setEtapaDialog(null);
    } catch {
      toast({ title: "Erro ao salvar etapa", variant: "destructive" });
    }
  };

  const handleConfirmDeleteEtapa = async () => {
    if (!etapaDelete) return;
    const fallback = etapas.find((e) => e.id !== etapaDelete.id);
    if (!fallback) {
      toast({ title: "Não é possível apagar a última etapa", variant: "destructive" });
      setEtapaDelete(null);
      return;
    }
    try {
      await deleteEtapa.mutateAsync({ id: etapaDelete.id, slug: etapaDelete.slug, fallbackSlug: fallback.slug });
      toast({ title: `Etapa apagada. Cards movidos para "${fallback.nome}".` });
    } catch {
      toast({ title: "Erro ao apagar etapa", variant: "destructive" });
    } finally {
      setEtapaDelete(null);
    }
  };

  if (isLoading || loadingEtapas) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-32" />
        <div className="flex gap-3 overflow-x-auto pb-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="min-w-[220px] sm:min-w-[260px] flex-1">
              <Skeleton className="h-[300px] w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Kanban</h1>
          <p className="text-muted-foreground mt-1 text-sm hidden sm:block">Arraste os cards para mover entre etapas — arraste o topo da coluna para reordenar</p>
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial sm:max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar cliente..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Button variant="outline" size="sm" className="gap-2 shrink-0" onClick={openCreateEtapa}>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Etapa</span>
          </Button>
          {pendingAgendaEvents.length > 0 && (
            <Link to="/configuracoes">
              <Button variant="outline" size="sm" className="gap-2 relative shrink-0">
                <Calendar className="h-4 w-4" />
                <span className="hidden sm:inline">Leads da Agenda</span>
                <span className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {pendingAgendaEvents.length}
                </span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {busca && (
        <p className="text-sm text-muted-foreground">
          {propostasFiltradas.length} resultado{propostasFiltradas.length !== 1 ? "s" : ""} para <strong>"{busca}"</strong>
        </p>
      )}

      <DragDropContext onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <Droppable droppableId="board" type="COLUMN" direction="horizontal">
          {(boardProvided) => (
            <div
              ref={boardProvided.innerRef}
              {...boardProvided.droppableProps}
              className="flex gap-3 overflow-x-auto pb-20 snap-x snap-mandatory items-start"
            >
              {etapas.map((etapa, colIndex) => {
                const items = propostasFiltradas.filter((p) => p.status === etapa.slug);
                const style = etapaStyle(etapa.cor);
                return (
                  <Draggable draggableId={etapa.id} index={colIndex} key={etapa.id}>
                    {(colProvided, colSnapshot) => (
                      <div
                        ref={colProvided.innerRef}
                        {...colProvided.draggableProps}
                        className={`min-w-[220px] sm:min-w-[260px] flex-1 snap-start ${colSnapshot.isDragging ? "opacity-90" : ""}`}
                      >
                        <div className={`rounded-xl border-t-[3px] ${style.border} ${style.bg} p-3 shadow-sm`}>
                          <div className="flex items-center justify-between mb-3 group">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span {...colProvided.dragHandleProps} className="cursor-grab active:cursor-grabbing text-muted-foreground/50 hover:text-muted-foreground shrink-0">
                                <GripVertical className="h-4 w-4" />
                              </span>
                              <h3 className="font-semibold text-sm truncate">{etapa.nome}</h3>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${style.badge} shrink-0`}>
                                {items.length}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                              <button onClick={() => openEditEtapa(etapa)} className="p-1 rounded hover:bg-black/5 text-muted-foreground" aria-label="Renomear etapa">
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button onClick={() => setEtapaDelete(etapa)} className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-600" aria-label="Apagar etapa">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <Droppable droppableId={etapa.slug} type="CARD">
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                                className={`min-h-[200px] space-y-2 transition-colors rounded-lg p-1 ${
                                  snapshot.isDraggingOver ? style.dragOver : ""
                                }`}
                              >
                                {items.map((proposta, index) => {
                                  const vazia = isPropostaVazia(proposta);
                                  return (
                                    <Draggable key={proposta.id} draggableId={proposta.id} index={index}>
                                      {(provided, snapshot) => (
                                        <Card
                                          ref={provided.innerRef}
                                          {...provided.draggableProps}
                                          {...provided.dragHandleProps}
                                          onClick={() => setSelectedProposta(proposta)}
                                          className={`p-3 cursor-grab active:cursor-grabbing transition-all duration-200 border-0 shadow-sm hover:shadow-md ${
                                            snapshot.isDragging ? "shadow-xl ring-2 ring-primary/20 rotate-1" : ""
                                          } ${vazia ? "border-l-4 border-l-amber-400" : ""}`}
                                        >
                                          <div className="flex items-start justify-between">
                                            <p className="font-medium text-sm truncate flex-1 pr-1">{proposta.cliente_nome}</p>
                                            {vazia && (
                                              <Badge variant="outline" className="text-[9px] py-0 bg-amber-50 text-amber-600 border-amber-200 shrink-0">
                                                Sem proposta
                                              </Badge>
                                            )}
                                          </div>
                                          {proposta.cliente_empresa && (
                                            <p className="text-xs text-muted-foreground truncate">{proposta.cliente_empresa}</p>
                                          )}
                                          {!vazia && (
                                            <p className="text-sm font-bold text-foreground mt-1">
                                              {formatCurrency(proposta.valor_total)}
                                            </p>
                                          )}
                                          <div className="flex flex-wrap gap-1 mt-2">
                                            {proposta.proposta_servicos?.map((s) => (
                                              <Badge key={s.id} variant="outline" className="text-[10px] py-0 font-normal">
                                                {s.servico_nome}
                                              </Badge>
                                            ))}
                                          </div>
                                          <div className="flex items-center justify-between mt-1">
                                            <p className="text-[10px] text-muted-foreground">
                                              {new Date(proposta.created_at).toLocaleDateString("pt-BR")}
                                            </p>
                                            {proposta.cliente_whatsapp && (
                                              <a
                                                href={formatWhatsAppUrl(proposta.cliente_whatsapp, proposta.cliente_nome, proposta.public_token)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                aria-label={`WhatsApp de ${proposta.cliente_nome}`}
                                                className="text-green-500 hover:text-green-600 transition-colors"
                                                onClick={(e) => e.stopPropagation()}
                                                onMouseDown={(e) => e.stopPropagation()}
                                              >
                                                <MessageCircle className="h-4 w-4" />
                                              </a>
                                            )}
                                          </div>
                                        </Card>
                                      )}
                                    </Draggable>
                                  );
                                })}
                                {provided.placeholder}
                              </div>
                            )}
                          </Droppable>
                        </div>
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {boardProvided.placeholder}
            </div>
          )}
        </Droppable>

        {/* Delete drop zone (só para cards) */}
        <div
          className={`fixed bottom-0 left-0 right-0 z-50 flex justify-center transition-all duration-300 pointer-events-none ${
            isDraggingCard ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
          }`}
        >
          <Droppable droppableId={DELETE_ZONE_ID} type="CARD">
            {(provided, snapshot) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className={`pointer-events-auto mb-6 px-10 py-4 rounded-2xl flex items-center gap-3 transition-all duration-200 shadow-2xl ${
                  snapshot.isDraggingOver
                    ? "bg-red-500 text-white scale-110 shadow-red-500/40"
                    : "bg-neutral-900 text-neutral-300 scale-100"
                }`}
              >
                <Trash2 className={`h-5 w-5 transition-transform duration-200 ${snapshot.isDraggingOver ? "scale-125" : ""}`} />
                <span className="font-semibold text-sm">
                  {snapshot.isDraggingOver ? "Solte para apagar" : "Arraste aqui para apagar"}
                </span>
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </div>
      </DragDropContext>

      {/* Modal de detalhes */}
      <Dialog open={!!selectedProposta} onOpenChange={() => setSelectedProposta(null)}>
        <DialogContent className="max-w-[95vw] sm:max-w-md">
          {selectedProposta && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 flex-wrap">
                  {selectedProposta.cliente_nome}
                  {isPropostaVazia(selectedProposta) && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200">
                      Lead sem proposta
                    </Badge>
                  )}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {selectedProposta.cliente_empresa && (
                  <p className="text-sm text-muted-foreground">
                    <strong>Empresa:</strong> {selectedProposta.cliente_empresa}
                  </p>
                )}
                {selectedProposta.cliente_whatsapp && (
                  <p className="text-sm text-muted-foreground flex items-center gap-2 flex-wrap">
                    <strong>WhatsApp:</strong>{" "}
                    <a
                      href={formatWhatsAppUrl(selectedProposta.cliente_whatsapp, selectedProposta.cliente_nome, selectedProposta.public_token)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-green-600 hover:underline flex items-center gap-1"
                    >
                      {selectedProposta.cliente_whatsapp}
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  </p>
                )}

                {selectedProposta.public_token && (
                  <Button variant="outline" size="sm" className="gap-1.5 h-8" onClick={() => handleCopyLink(selectedProposta)}>
                    <Link2 className="h-3.5 w-3.5" />
                    Copiar link público
                  </Button>
                )}

                {isPropostaVazia(selectedProposta) ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
                    <p className="text-sm text-amber-700">
                      Este lead ainda não tem uma proposta definida. Clique abaixo para criar a proposta completa com serviços e valores.
                    </p>
                    <Button onClick={() => handleCriarProposta(selectedProposta)} className="w-full gap-2">
                      <FilePlus className="h-4 w-4" />
                      Criar Proposta
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="bg-muted/50 rounded-lg p-3">
                      <p className="text-sm text-muted-foreground">Valor Total</p>
                      <p className="text-xl font-bold">{formatCurrency(selectedProposta.valor_total)}</p>
                    </div>

                    {selectedProposta.proposta_servicos && selectedProposta.proposta_servicos.length > 0 && (
                      <div>
                        <p className="text-sm font-medium mb-2">Itens:</p>
                        <div className="space-y-1">
                          {selectedProposta.proposta_servicos.map((s: any) => {
                            const qty = Number(s.quantidade) || 1;
                            const subtotal = (Number(s.valor_mensal) || 0) * qty;
                            return (
                              <div key={s.id} className="flex justify-between text-sm">
                                <span>{s.servico_nome} <span className="text-muted-foreground">× {qty}</span></span>
                                <span className="font-medium">{formatCurrency(subtotal)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <Button
                      variant="outline"
                      className="w-full gap-2 mt-2"
                      onClick={() => { navigate(`/nova-proposta?propostaId=${selectedProposta.id}`); setSelectedProposta(null); }}
                    >
                      <Pencil className="h-4 w-4" />
                      Editar Proposta
                    </Button>
                  </div>
                )}

                {selectedProposta.observacoes && (
                  <div>
                    <p className="text-sm font-medium mb-1">Observações:</p>
                    <p className="text-sm text-muted-foreground">{selectedProposta.observacoes}</p>
                  </div>
                )}

                {atividades.length > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <p className="text-sm font-medium">Últimas atividades</p>
                    <div className="space-y-1.5">
                      {atividades.slice(0, 3).map((a) => (
                        <div key={a.id} className="text-xs p-2 rounded-lg bg-muted/40 flex gap-2">
                          <span className="font-medium capitalize">{a.tipo}:</span>
                          <span className="text-muted-foreground flex-1">{a.descricao}</span>
                          <span className="text-muted-foreground/60 shrink-0">
                            {new Date(a.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      ))}
                    </div>
                    <Link to="/propostas" onClick={() => setSelectedProposta(null)} className="text-xs text-primary hover:underline">
                      Ver todas as atividades →
                    </Link>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog criar/editar etapa */}
      <Dialog open={!!etapaDialog} onOpenChange={(open) => !open && setEtapaDialog(null)}>
        <DialogContent className="max-w-[95vw] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{etapaDialog?.mode === "edit" ? "Renomear etapa" : "Nova etapa"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input
                value={etapaNome}
                onChange={(e) => setEtapaNome(e.target.value)}
                placeholder="Ex: Aguardando pagamento"
                onKeyDown={(e) => e.key === "Enter" && handleSaveEtapa()}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>Cor</Label>
              <div className="flex flex-wrap gap-2">
                {ETAPA_CORES.map((cor) => (
                  <button
                    key={cor}
                    type="button"
                    onClick={() => setEtapaCor(cor)}
                    aria-label={cor}
                    className={`h-7 w-7 rounded-full ${etapaStyle(cor).dot} transition-transform ${
                      etapaCor === cor ? "ring-2 ring-offset-2 ring-foreground scale-110" : "hover:scale-105"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEtapaDialog(null)}>Cancelar</Button>
            <Button onClick={handleSaveEtapa}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de deleção de proposta */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar proposta?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja apagar a proposta de <strong>{deleteTarget?.cliente_nome}</strong>?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de deleção de etapa */}
      <AlertDialog open={!!etapaDelete} onOpenChange={(open) => !open && setEtapaDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar etapa "{etapaDelete?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Os cards nesta etapa serão movidos para a primeira etapa disponível. A etapa em si será removida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteEtapa}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar etapa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
