import React from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./supabase";

const baseUrl = import.meta.env.BASE_URL;
const defaultEventTable = "eventos_adversos";
const defaultSatisfactionTable =
  import.meta.env.VITE_SUPABASE_SATISFACTION_TABLE || "pesquisa_satisfacao";

function dashboardSatisfactionRows(rows) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).filter(([column]) => {
        const name = column
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/_/g, " ")
          .trim();

        return (
          name.includes("avalia") ||
          name.includes("carimbo") ||
          name === "created at" ||
          name === "timestamp" ||
          name === "data" ||
          name.includes("periodo") ||
          name.startsWith("voce e") ||
          name === "elogio sugestao reclamacao" ||
          [
            "atendimento recepcao",
            "enfermagem",
            "medico",
            "copa",
            "limpeza organizacao",
          ].includes(name)
        );
      }),
    ),
  );
}

function dashboardEventRows(rows) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).filter(([column]) => {
        const name = column
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/_/g, " ")
          .trim();

        return (
          name.includes("setor") ||
          name.includes("tipo") ||
          name.includes("turno") ||
          name.includes("carimbo") ||
          name.includes("falha medicacao") ||
          name === "created at" ||
          name === "timestamp" ||
          name === "data" ||
          /^data(?: (?:da|do|de))? (ocorr|incid)/.test(name)
        );
      }),
    ),
  );
}

export default function IndicatorsPage() {
  const frameRef = React.useRef(null);
  const frameLoadHandlerRef = React.useRef(null);
  const navigate = useNavigate();

  React.useEffect(() => {
    function handleFrameMessage(event) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frameRef.current?.contentWindow
      ) {
        return;
      }

      if (event.data?.type === "fluxo-upa:navigate-home") navigate("/");
      if (event.data?.type === "fluxo-upa:navigate-profile") navigate("/perfil");
    }

    window.addEventListener("message", handleFrameMessage);
    return () => window.removeEventListener("message", handleFrameMessage);
  }, [navigate]);

  React.useEffect(() => {
    let active = true;
    let activeTable = "";
    let generation = 0;
    let requestId = 0;
    let channel = null;
    let activeRequestController = null;
    let refreshTimeout;
    let pollingInterval;
    let loading = false;
    let queryError = "";
    let realtimeError = "";
    let activeEventTable = "";
    let eventGeneration = 0;
    let eventRequestId = 0;
    let eventChannel = null;
    let activeEventRequestController = null;
    let eventRefreshTimeout;
    let eventPollingInterval;
    let eventLoading = false;
    let eventQueryError = "";
    let eventRealtimeError = "";

    function sendToFrame(message) {
      frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
    }

    function sendEventsStatus() {
      sendToFrame({
        type: "fluxo-upa:events:status",
        message:
          eventQueryError ||
          eventRealtimeError ||
          (eventLoading ? "Conectando ao Supabase para carregar todos os eventos..." : ""),
        error: Boolean(eventQueryError),
      });
    }

    function sendStatus() {
      sendToFrame({
        type: "fluxo-upa:satisfaction:status",
        message:
          queryError ||
          realtimeError ||
          (loading ? "Conectando à tabela de satisfação no Supabase..." : ""),
      });
    }

    async function refreshSatisfaction(table, tableGeneration) {
      const currentRequest = ++requestId;
      activeRequestController?.abort();
      const requestController = new AbortController();
      activeRequestController = requestController;
      let requestTimedOut = false;
      const timeoutId = window.setTimeout(() => {
        requestTimedOut = true;
        requestController.abort();
      }, 15_000);
      const rows = [];
      let rowCount = 0;

      try {
        const pageSize = 500;
        for (let offset = 0; ; offset += pageSize) {
          if (!supabase) {
            throw new Error(
              "Supabase não está configurado neste ambiente. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY e reinicie o servidor local.",
            );
          }

          const { data, error } = await supabase
            .from(table)
            .select(
              "id,created_at,carimbo_data_hora,voce_e,periodo_atendimento,atendimento_recepcao,enfermagem,medico,copa,limpeza_organizacao,elogio_sugestao_reclamacao",
            )
            .order("id", { ascending: true })
            .range(offset, offset + pageSize - 1)
            .abortSignal(requestController.signal);
          if (error) throw error;

          const page = data || [];
          rowCount += page.length;
          rows.push(...dashboardSatisfactionRows(page));
          if (page.length < pageSize) break;
        }

        if (!active || tableGeneration !== generation || currentRequest !== requestId) {
          return;
        }

        queryError = "";
        loading = false;
        sendToFrame({
          type: "fluxo-upa:satisfaction:data",
          table,
          rowCount,
          rows,
          updatedAt: new Date().toISOString(),
        });
        sendStatus();
      } catch (error) {
        if (!active || tableGeneration !== generation || currentRequest !== requestId) {
          return;
        }

        console.error("Could not load satisfaction data from Supabase.", error);
        const message =
          requestTimedOut
            ? "A consulta ao Supabase excedeu 15 segundos. Tente atualizar novamente."
            : error && typeof error === "object" && "message" in error
              ? String(error.message)
              : String(error);
        queryError = `Erro ao carregar a pesquisa de satisfação: ${message}`;
        loading = false;
        sendStatus();
      } finally {
        window.clearTimeout(timeoutId);
        if (activeRequestController === requestController) {
          activeRequestController = null;
        }
      }
    }

    async function refreshEvents(table, tableGeneration) {
      const currentRequest = ++eventRequestId;
      activeEventRequestController?.abort();
      const requestController = new AbortController();
      activeEventRequestController = requestController;
      let requestTimedOut = false;
      const timeoutId = window.setTimeout(() => {
        requestTimedOut = true;
        requestController.abort();
      }, 30_000);
      const rows = [];

      try {
        for (let offset = 0; ; offset += 500) {
          if (!supabase) {
            throw new Error(
              "Supabase não está configurado neste ambiente. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY e reinicie o servidor local.",
            );
          }

          let query = supabase.from(table).select("*");
          if (table === "eventos_adversos") {
            query = query.order("id", { ascending: true });
          }
          const { data, error } = await query
            .range(offset, offset + 499)
            .abortSignal(requestController.signal);
          if (error) throw error;

          const page = data || [];
          rows.push(...page);
          if (page.length < 500) break;
        }

        if (
          !active ||
          tableGeneration !== eventGeneration ||
          currentRequest !== eventRequestId
        ) {
          return;
        }

        eventQueryError = "";
        eventLoading = false;
        sendToFrame({
          type: "fluxo-upa:events:data",
          table,
          rowCount: rows.length,
          rows: dashboardEventRows(rows),
          updatedAt: new Date().toISOString(),
        });
        sendEventsStatus();
      } catch (error) {
        if (
          !active ||
          tableGeneration !== eventGeneration ||
          currentRequest !== eventRequestId
        ) {
          return;
        }

        console.error("Could not load adverse event data from Supabase.", error);
        const message =
          requestTimedOut
            ? "A consulta ao Supabase excedeu 30 segundos. Tente atualizar novamente."
            : error && typeof error === "object" && "message" in error
              ? String(error.message)
              : String(error);
        eventQueryError = `Erro ao carregar eventos adversos: ${message}`;
        eventLoading = false;
        sendEventsStatus();
      } finally {
        window.clearTimeout(timeoutId);
        if (activeEventRequestController === requestController) {
          activeEventRequestController = null;
        }
      }
    }

    function stopSynchronization() {
      window.clearTimeout(refreshTimeout);
      window.clearInterval(pollingInterval);
      activeRequestController?.abort();
      activeRequestController = null;
      if (channel) {
        const previousChannel = channel;
        channel = null;
        void supabase
          .removeChannel(previousChannel)
          .catch((error) =>
            console.error("Could not remove the satisfaction Realtime channel.", error),
          );
      }
    }

    function stopEventSynchronization() {
      window.clearTimeout(eventRefreshTimeout);
      window.clearInterval(eventPollingInterval);
      activeEventRequestController?.abort();
      activeEventRequestController = null;
      if (eventChannel) {
        const previousChannel = eventChannel;
        eventChannel = null;
        void supabase
          .removeChannel(previousChannel)
          .catch((error) =>
            console.error("Could not remove the adverse events Realtime channel.", error),
          );
      }
    }

    function startEventSynchronization(requestedTable) {
      const table = String(requestedTable || defaultEventTable).trim();
      if (!/^[\w \u00c0-\u024f-]{1,63}$/.test(table)) {
        eventQueryError = "O nome da tabela de eventos adversos configurado é inválido.";
        eventLoading = false;
        sendEventsStatus();
        return;
      }
      if (table === activeEventTable) return;
      if (!supabase) {
        eventQueryError =
          "Supabase não está configurado neste ambiente. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY e reinicie o servidor local.";
        eventLoading = false;
        sendEventsStatus();
        return;
      }

      stopEventSynchronization();
      activeEventTable = table;
      const tableGeneration = ++eventGeneration;
      eventLoading = true;
      eventQueryError = "";
      eventRealtimeError = "";
      sendEventsStatus();
      void refreshEvents(table, tableGeneration);

      eventChannel = supabase
        .channel(`indicators-events-${Date.now()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          () => {
            if (!active || tableGeneration !== eventGeneration) return;
            window.clearTimeout(eventRefreshTimeout);
            eventRefreshTimeout = window.setTimeout(
              () => void refreshEvents(table, tableGeneration),
              200,
            );
          },
        )
        .subscribe((status, error) => {
          if (!active || tableGeneration !== eventGeneration) return;

          if (status === "SUBSCRIBED") {
            eventRealtimeError = "";
            sendEventsStatus();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("Adverse events Realtime subscription failed.", status, error);
            eventRealtimeError =
              "Atualização em tempo real indisponível; os dados continuarão sendo consultados a cada minuto.";
            sendEventsStatus();
          }
        });

      eventPollingInterval = window.setInterval(
        () => void refreshEvents(table, tableGeneration),
        60_000,
      );
    }

    function startSynchronization(requestedTable) {
      const table = String(requestedTable || defaultSatisfactionTable).trim();
      if (!/^[\w \u00c0-\u024f-]{1,63}$/.test(table)) {
        queryError = "O nome da tabela de satisfação configurado é inválido.";
        loading = false;
        sendStatus();
        return;
      }
      if (table === activeTable) return;
      if (!supabase) {
        queryError =
          "Supabase não está configurado neste ambiente. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY e reinicie o servidor local.";
        loading = false;
        sendStatus();
        return;
      }

      stopSynchronization();
      activeTable = table;
      const tableGeneration = ++generation;
      loading = true;
      queryError = "";
      realtimeError = "";
      sendStatus();
      void refreshSatisfaction(table, tableGeneration);

      channel = supabase
        .channel(`indicators-satisfaction-${Date.now()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table },
          () => {
            if (!active || tableGeneration !== generation) return;
            window.clearTimeout(refreshTimeout);
            refreshTimeout = window.setTimeout(
              () => void refreshSatisfaction(table, tableGeneration),
              200,
            );
          },
        )
        .subscribe((status, error) => {
          if (!active || tableGeneration !== generation) return;

          if (status === "SUBSCRIBED") {
            realtimeError = "";
            sendStatus();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("Satisfaction Realtime subscription failed.", status, error);
            realtimeError =
              "Atualização em tempo real indisponível; os dados continuarão sendo consultados a cada minuto.";
            sendStatus();
          }
        });

      pollingInterval = window.setInterval(
        () => void refreshSatisfaction(table, tableGeneration),
        60_000,
      );
    }

    function handleSatisfactionMessage(event) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frameRef.current?.contentWindow
      ) {
        return;
      }

      if (event.data?.type === "fluxo-upa:satisfaction:configure") {
        startSynchronization(event.data.table);
      } else if (event.data?.type === "fluxo-upa:satisfaction:refresh" && activeTable) {
        void refreshSatisfaction(activeTable, generation);
      }
    }

    function handleEventsMessage(event) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frameRef.current?.contentWindow
      ) {
        return;
      }

      if (event.data?.type === "fluxo-upa:events:configure") {
        startEventSynchronization(event.data.table);
      } else if (
        event.data?.type === "fluxo-upa:events:refresh" &&
        activeEventTable
      ) {
        void refreshEvents(activeEventTable, eventGeneration);
      }
    }

    function requestConfiguration() {
      frameRef.current?.contentWindow?.postMessage(
        { type: "fluxo-upa:satisfaction:request-config" },
        window.location.origin,
      );
    }

    function handleFrameLoad() {
      requestConfiguration();
      sendToFrame({ type: "fluxo-upa:events:request-config" });
      sendEventsStatus();
      if (activeEventTable) {
        eventLoading = true;
        eventQueryError = "";
        sendEventsStatus();
        void refreshEvents(activeEventTable, eventGeneration);
      }
      if (activeTable) {
        loading = true;
        queryError = "";
        sendStatus();
        void refreshSatisfaction(activeTable, generation);
      } else {
        startSynchronization(defaultSatisfactionTable);
      }
    }

    frameLoadHandlerRef.current = handleFrameLoad;
    window.addEventListener("message", handleSatisfactionMessage);
    window.addEventListener("message", handleEventsMessage);
    requestConfiguration();
    startEventSynchronization(defaultEventTable);
    startSynchronization(defaultSatisfactionTable);

    return () => {
      active = false;
      frameLoadHandlerRef.current = null;
      window.removeEventListener("message", handleSatisfactionMessage);
      window.removeEventListener("message", handleEventsMessage);
      stopEventSynchronization();
      stopSynchronization();
    };
  }, []);

  return (
    <div className="indicator-embed-page">
      <iframe
        ref={frameRef}
        className="indicator-embed-frame"
        src={`${baseUrl}indicadores1.0.html`}
        title="Painel de indicadores de eventos adversos e pesquisa de satisfação"
        onLoad={() => frameLoadHandlerRef.current?.()}
      />
    </div>
  );
}
