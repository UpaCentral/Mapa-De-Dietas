import React from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  clearSystemStorageCache,
  loadSystemState,
  saveLoadedSystemState,
} from "./supabase-storage";
import {
  clearPersistedSupabaseSession,
  supabase,
  supabaseConfigured,
} from "./supabase";
import "./design-tokens.css";
import "./portal.css";
import "./styles.css";

const baseUrl = import.meta.env.BASE_URL;
const formUrl =
  "https://docs.google.com/forms/d/1BDocUS5J6E7fAREA5yRss9-AtJF7OATRQU3U7uTCD6w/viewform?edit_requested=true&pli=1";
const ticketUrl = "https://upacentral.netlify.app/";
const IndicatorsPage = React.lazy(() => import("./IndicatorsPage"));

const systems = [
  {
    id: "cabecalho",
    title: "Cabeceira do Paciente",
    category: "Assistencial",
    description: "Informações e identificação à beira do leito.",
    file: "CABECEIRA DO PACIENTE.html",
  },
  {
    id: "dietas",
    title: "Mapa de Dietas 3.0",
    category: "Nutrição",
    description: "Controle e organização das dietas dos pacientes.",
    file: "MAPA DE DIETAS 3.0.html",
  },
  {
    id: "processo",
    title: "Processo de Enfermagem",
    category: "Enfermagem",
    description: "Registro e acompanhamento do processo de enfermagem.",
    file: "PROCESSO DE ENFERMAGEM.html",
  },
  {
    id: "sae",
    title: "SAE Enfermagem",
    category: "Enfermagem",
    description: "Sistematização da Assistência de Enfermagem.",
    file: "SAE ENFERMAGEM.html",
  },
];

const extensions = [
  [200, "Recepção"],
  [201, "Sala Verde"],
  [202, "Triagem 2"],
  [203, "Farmácia"],
  [204, "Consultório 3"],
  [205, "Sala Amarela"],
  [206, "Consultório 10"],
  [207, "Sutura"],
  [208, "Vermelha"],
  [209, "Psiquiatria"],
  [210, "Serviço Social"],
  [211, "Odontologia"],
  [212, "SCIH"],
  [213, "Pediatria"],
  [214, "Médicos"],
  [215, "SESMT"],
  [216, "Laboratório"],
  [217, "Respiratório"],
  [218, "Consultório 4"],
  [219, "Consultório 2"],
  [220, "Consultório 9"],
  [221, "Consultório 8"],
  [222, "Consultório 7"],
  [223, "Consultório 6"],
  [227, "Consultório 1"],
  [229, "Sala TI"],
  [230, "Consultório 5"],
  [231, "Direção Geral"],
];

const legacyApps = Object.fromEntries(
  systems.map((system) => [
    system.id,
    { id: system.id, title: system.title, file: system.file },
  ]),
);

function scrollToSection(sectionId) {
  document.getElementById(sectionId)?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

function useRevealAnimations(search) {
  React.useEffect(() => {
    const elements = document.querySelectorAll(".rev");

    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("on"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("on");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );

    elements.forEach((element, index) => {
      element.style.transitionDelay = `${(index % 6) * 80}ms`;
      observer.observe(element);
    });

    return () => observer.disconnect();
  }, [search]);
}

function PreviewFrame({ file, title }) {
  const frameRef = React.useRef(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const card = frameRef.current?.closest(".card");
    if (!card) return undefined;

    const updateScale = () => {
      card.style.setProperty("--s", (card.clientWidth / 1280) * 1.02);
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <iframe
      className={`prev${ready ? " prev-ready" : ""}`}
      ref={frameRef}
      src={`${baseUrl}legacy/${encodeURIComponent(file)}`}
      loading="lazy"
      tabIndex="-1"
      title={`Prévia de ${title}`}
      onLoad={() => setReady(true)}
      aria-hidden="true"
    />
  );
}

function SystemCard({ system, showPreview }) {
  return (
    <Link className="card rev" to={`/apps/${system.id}`}>
      {showPreview ? (
        <PreviewFrame file={system.file} title={system.title} />
      ) : (
        <div className="public-preview" aria-hidden="true">
          <span>Acesso para profissionais autorizados</span>
        </div>
      )}
      <span className="tag">{system.category}</span>
      <div className="info">
        <h3>{system.title}</h3>
        <p>{system.description}</p>
        <span className="btn">{showPreview ? "Abrir sistema →" : "Entrar para abrir →"}</span>
      </div>
    </Link>
  );
}

function EventCard() {
  return (
    <a className="card rev" href={formUrl} target="_blank" rel="noreferrer">
      <img
        className="preview-image"
        src={`${baseUrl}legacy/eventos-adversos-preview.png`}
        alt=""
        loading="lazy"
      />
      <span className="tag">Eventos Adversos</span>
      <div className="info">
        <h3>Eventos Adversos</h3>
        <p>Sistematização de Eventos Adversos</p>
        <span className="btn">Abrir sistema →</span>
      </div>
    </a>
  );
}

function HomePage({
  onSignOut,
  canViewIndicators,
  isAuthenticated,
  isAdmin,
  showSystemPreviews,
}) {
  const [search, setSearch] = React.useState("");
  const filteredExtensions = extensions.filter(([number, label]) =>
    `${number} ${label}`
      .toLocaleLowerCase("pt-BR")
      .includes(search.toLocaleLowerCase("pt-BR").trim()),
  );

  useRevealAnimations(search);

  return (
    <>
      <a className="skip-link" href="#sistemas">
        Ir para os sistemas
      </a>
      <div className="aura" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <nav aria-label="Navegação principal">
        <a
          href="#inicio"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection("inicio");
          }}
        >
          Início
        </a>
        <a
          href="#sistemas"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection("sistemas");
          }}
        >
          Sistemas
        </a>
        <a
          href="#ramais"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection("ramais");
          }}
        >
          Ramais
        </a>
        <a
          href="#chamado"
          onClick={(event) => {
            event.preventDefault();
            scrollToSection("chamado");
          }}
        >
          Abra seu Chamado
        </a>
        {canViewIndicators && <Link to="/indicadores">Indicadores</Link>}
        {isAuthenticated && (
          <Link to="/perfil">{isAdmin ? "Administração" : "Perfil"}</Link>
        )}
        {!isAuthenticated && <Link className="nav-login" to="/login">Entrar</Link>}
      </nav>

      <main id="main-content">
        <section id="inicio">
          <div className="logo-box rev">
            <img
              src={`${baseUrl}assets/fucs-logo.jpg`}
              alt="Logo FUCS - Fundação Universidade de Caxias do Sul"
            />
          </div>
          <h1 className="hero-titulo rev">Fluxo Upa Central</h1>
          <p className="hero-sub rev">Fundação Universidade de Caxias do Sul</p>
          <div className="faixa rev">UPA Central 24H - FUCS</div>
          <div className="badge24 rev">
            <span className="dot" />
            Atendimento 24H
          </div>
          <div className="seta" aria-hidden="true">⌄</div>
        </section>

        <section id="sistemas">
          <h2 className="titulo rev">🖥️ Sistemas</h2>
          <div className="grade">
            {systems.map((system) => (
              <SystemCard
                key={system.id}
                system={system}
                showPreview={showSystemPreviews}
              />
            ))}
            <EventCard />
          </div>
        </section>

        <section id="ramais">
          <h2 className="titulo rev">📞 Lista de Ramais</h2>
          <input
            className="busca rev"
            type="search"
            aria-label="Buscar ramal ou setor"
            placeholder="Buscar ramal ou setor..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="ramais" id="lista" aria-live="polite">
            {filteredExtensions.map(([number, label]) => (
              <div className="ramal rev" key={number}>
                <b>{number}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="principal pill rev">
            Número Principal <strong>(54) 3698-0231</strong>
          </div>
        </section>

        <section id="chamado">
          <h2 className="titulo rev">🧰 Abra seu Chamado</h2>
          <div className="chamado">
            <div className="painel rev">
              <h3>Abra seu Chamado</h3>
              <p>
                Aponte a câmera do seu celular para o QR Code e acesse{" "}
                <strong>o sistema de chamados</strong>.
              </p>
              <div className="qr">
                <QRCodeSVG
                  value={ticketUrl}
                  level="M"
                  title="QR Code do sistema de chamados"
                />
              </div>
              <a
                className="link"
                href={ticketUrl}
                target="_blank"
                rel="noreferrer"
              >
                https://upacentral.netlify.app/
              </a>
            </div>
            <div className="painel suporte rev">
              <h4>SUPORTE / CONTATO</h4>
              <p>
                Em caso de dúvidas ou dificuldades, entre em contato pelo ramal
                ou pelo número principal.
              </p>
              <p>
                Ramal da TI:{" "}
                <strong className="ramal-ti">229 – Sala TI</strong>
              </p>
              <p className="tel">(54) 3698-0231</p>
              <p>
                <span className="badge24">
                  <span className="dot" /> ATENDIMENTO 24H
                </span>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer>
        {isAuthenticated ? (
          <button className="logout-button" type="button" onClick={onSignOut}>
            Sair do sistema
          </button>
        ) : (
          <Link className="logout-button" to="/login">
            Entrar no sistema
          </Link>
        )}
        <div>© Fluxo TI · UPA Central 24H – FUCS</div>
      </footer>
    </>
  );
}

function LegacyApp({ app, session, userProfile, profileLoading }) {
  const src = `${baseUrl}legacy/${encodeURIComponent(app.file)}`;
  const frameRef = React.useRef(null);
  const isPrimaryClinicalAdmin =
    userProfile?.is_primary_admin === true &&
    userProfile?.is_active === true &&
    userProfile?.email?.trim().toLocaleLowerCase("pt-BR") === "upa.ucs@hotmail.com" &&
    session.user.email?.trim().toLocaleLowerCase("pt-BR") === "upa.ucs@hotmail.com";
  const [loadError, setLoadError] = React.useState("");
  const [syncError, setSyncError] = React.useState("");
  const [loaded, setLoaded] = React.useState(false);
  const [frameLoaded, setFrameLoaded] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState("Dados carregados");

  React.useEffect(() => {
    let active = true;
    if (profileLoading) return () => {
      active = false;
    };
    setLoaded(false);
    setFrameLoaded(false);
    setLoadError("");
    setSyncError("");
    setSyncStatus("Carregando os dados...");

    loadSystemState(app.id, session.user.id, isPrimaryClinicalAdmin)
      .then(() => {
        if (active) setLoaded(true);
      })
      .catch((error) => {
        if (active) {
          setLoadError(error.message || "Não foi possível carregar os dados.");
        }
      });

    return () => {
      active = false;
    };
  }, [app.id, isPrimaryClinicalAdmin, profileLoading, session.user.id]);

  React.useEffect(() => {
    if (!loaded) return undefined;

    let timeout;
    let saveQueue = Promise.resolve();
    let active = true;

    function replyToClinicalApp(message) {
      frameRef.current?.contentWindow?.postMessage(
        { systemId: app.id, ...message },
        window.location.origin,
      );
    }

    async function handlePatientHistoryMessage(message) {
      if (message.type === "upa-patient-history-list") {
        try {
          const now = new Date().toISOString();
          const historyRecords = [];
          const pageSize = 500;
          let offset = 0;
          let totalCount = 0;

          do {
            const { data, error, count } = await supabase
              .from("historico_pacientes")
              .select(
                "id, system_id, patient_key, patient_name, record_number, snapshot, created_at, updated_at, expires_at",
                { count: "exact" },
              )
              .eq("system_id", app.id)
              .gt("expires_at", now)
              .order("updated_at", { ascending: false })
              .order("patient_key", { ascending: true })
              .range(offset, offset + pageSize - 1);
            if (error) throw error;

            const page = data || [];
            if (page.length === 0) break;
            historyRecords.push(...page);
            totalCount = count ?? offset + page.length;
            offset += page.length;
          } while (offset < totalCount && offset > 0);

          replyToClinicalApp({
            type: "upa-patient-history-response",
            requestId: message.requestId,
            records: historyRecords,
          });
        } catch (error) {
          replyToClinicalApp({
            type: "upa-patient-history-response",
            requestId: message.requestId,
            error: error.message || "Não foi possível carregar o histórico.",
          });
        }
        return;
      }

      if (message.type !== "upa-patient-history-save") return;
      if (message.error) {
        replyToClinicalApp({
          type: "upa-patient-history-save-result",
          error: message.error,
        });
        return;
      }
      if (
        typeof message.patientKey !== "string" ||
        !message.patientKey.trim() ||
        typeof message.patientName !== "string" ||
        !message.patientName.trim() ||
        !message.snapshot ||
        typeof message.snapshot !== "object" ||
        Array.isArray(message.snapshot)
      ) {
        replyToClinicalApp({
          type: "upa-patient-history-save-result",
          patientName: message.patientName || "",
          error: "Os dados de identificação do paciente estão incompletos.",
        });
        return;
      }

      try {
        const { error } = await supabase.from("historico_pacientes").upsert(
          {
            system_id: app.id,
            patient_key: message.patientKey.trim(),
            patient_name: message.patientName.trim(),
            record_number: String(message.recordNumber || "").trim(),
            snapshot: message.snapshot,
            updated_by: session.user.id,
          },
          { onConflict: "system_id,patient_key" },
        );
        if (error) throw error;

        replyToClinicalApp({
          type: "upa-patient-history-save-result",
          patientName: message.patientName,
        });
      } catch (error) {
        replyToClinicalApp({
          type: "upa-patient-history-save-result",
          patientName: message.patientName,
          error: error.message || "Não foi possível salvar o histórico.",
        });
      }
    }

    const onStorageChange = (event) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== frameRef.current?.contentWindow ||
        event.data?.systemId !== app.id
      ) {
        return;
      }

      if (event.data.type === "upa-clinical-settings-access-request") {
        replyToClinicalApp({
          type: "upa-clinical-settings-access",
          isPrimaryAdmin: isPrimaryClinicalAdmin,
        });
        return;
      }

      if (
        event.data.type === "upa-patient-history-list" ||
        event.data.type === "upa-patient-history-save"
      ) {
        void handlePatientHistoryMessage(event.data);
        return;
      }
      if (event.data.type !== "upa-system-storage-changed") return;

      window.clearTimeout(timeout);
      setSyncStatus("Salvando no banco de dados...");
      timeout = window.setTimeout(() => {
        saveQueue = saveQueue
          .then(() =>
            saveLoadedSystemState(
              app.id,
              session.user.id,
              isPrimaryClinicalAdmin,
            ),
          )
          .then(() => {
            if (active) {
              setSyncError("");
              setSyncStatus(
                `Salvo no banco às ${new Date().toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`,
              );
            }
          })
          .catch((error) => {
            if (active) {
              setSyncError(
                error.message || "Não foi possível sincronizar os dados.",
              );
              setSyncStatus("Falha ao salvar");
            }
          });
      }, 700);
    };

    window.addEventListener("message", onStorageChange);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      window.removeEventListener("message", onStorageChange);
    };
  }, [app.id, isPrimaryClinicalAdmin, loaded, session.user.id]);

  if (profileLoading) {
    return <LoadingScreen message="Verificando permissões..." />;
  }
  if (loadError) {
    return (
      <main className="not-found" role="alert">
        <h1>Falha ao carregar os dados</h1>
        <p>{loadError}</p>
        <Link to="/">Voltar ao portal</Link>
      </main>
    );
  }

  if (!loaded) {
    return <LoadingScreen message="Carregando os dados do Supabase..." />;
  }

  return (
    <main className="app-shell" aria-busy={!frameLoaded}>
      {!frameLoaded && (
        <div className="frame-skeleton" role="status" aria-live="polite">
          <span className="visually-hidden">Carregando {app.title}...</span>
          <div className="skeleton-line skeleton-line-short" />
          <div className="skeleton-card" />
          <div className="skeleton-card skeleton-card-tall" />
        </div>
      )}
      <iframe
        ref={frameRef}
        className={`legacy-frame${frameLoaded ? " frame-ready" : ""}`}
        title={app.title}
        src={src}
        onLoad={() => {
          setFrameLoaded(true);
          setSyncStatus("Dados sincronizados");
          frameRef.current?.contentWindow?.postMessage(
            {
              type: "upa-clinical-settings-access",
              systemId: app.id,
              isPrimaryAdmin: isPrimaryClinicalAdmin,
            },
            window.location.origin,
          );
        }}
      />
      {frameLoaded && (
        <div
          className={`sync-status${syncError ? " sync-status-error" : ""}`}
          role={syncError ? "alert" : "status"}
          aria-live="polite"
        >
          <span className="sync-status-dot" aria-hidden="true" />
          <span>{syncError ? "Falha na sincronização" : syncStatus}</span>
          {syncError && (
            <button
              type="button"
              onClick={() => {
                setSyncStatus("Tentando salvar novamente...");
                saveLoadedSystemState(
                  app.id,
                  session.user.id,
                  isPrimaryClinicalAdmin,
                )
                  .then(() => {
                    setSyncError("");
                    setSyncStatus("Salvo no banco de dados");
                  })
                  .catch((error) => {
                    setSyncError(
                      error.message || "Não foi possível sincronizar os dados.",
                    );
                    setSyncStatus("Falha ao salvar");
                  });
              }}
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </main>
  );
}

function LoadingScreen({ message }) {
  return (
    <main className="loading-screen" role="status" aria-live="polite">
      <span className="visually-hidden">{message}</span>
      <div className="loading-card" aria-hidden="true">
        <div className="skeleton-line skeleton-line-short" />
        <div className="skeleton-line" />
        <div className="skeleton-line skeleton-line-medium" />
        <div className="skeleton-card" />
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <main className="not-found">
      <h1>Página não encontrada</h1>
      <Link to="/">Voltar ao início</Link>
    </main>
  );
}

function formatCpf(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function isValidCpf(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!/^[0-9]{11}$/.test(digits) || /^([0-9])\1{10}$/.test(digits)) {
    return false;
  }

  function digit(length) {
    let total = 0;
    for (let index = 0; index < length; index += 1) {
      total += Number(digits[index]) * (length + 1 - index);
    }
    const result = (total * 10) % 11;
    return result === 10 ? 0 : result;
  }

  return digit(9) === Number(digits[9]) && digit(10) === Number(digits[10]);
}

async function getUserManagementErrorMessage(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  if (error?.name === "FunctionsFetchError" || message === "Failed to send a request to the Edge Function") {
    return "A função manage-users não está disponível neste projeto Supabase. Publique-a com `npx supabase functions deploy manage-users --project-ref ohycjthnenxigriputzm` e confirme se o projeto configurado no portal é o mesmo.";
  }
  if (error?.name === "FunctionsRelayError") {
    return "O Supabase não conseguiu encaminhar a solicitação para manage-users. Confira se a função está ativa no projeto correto e consulte os logs de Edge Functions.";
  }
  if (error?.name === "FunctionsHttpError" && error.context instanceof Response) {
    const response = error.context;
    const body = await response.clone().text();
    if (body) {
      try {
        const responseBody = JSON.parse(body);
        if (typeof responseBody?.error === "string") return responseBody.error;
        if (responseBody?.code === "NOT_FOUND") {
          return "A função manage-users não foi encontrada neste projeto. Publique-a com `supabase functions deploy manage-users`.";
        }
      } catch {
        return `A função manage-users respondeu HTTP ${response.status}: ${body}`;
      }
    }
    return `A função manage-users respondeu HTTP ${response.status} ${response.statusText}.`;
  }
  return message || "Não foi possível concluir a solicitação de gerenciamento.";
}

async function invokeUserManagement(body) {
  if (!supabase) {
    throw new Error("O Supabase não está configurado neste ambiente.");
  }
  const { data, error } = await supabase.functions.invoke("manage-users", { body });
  if (error) {
    console.error("UPA manage-users Edge Function request failed.", error);
    throw new Error(await getUserManagementErrorMessage(error));
  }
  if (!data || typeof data !== "object") {
    throw new Error("A função de gerenciamento retornou uma resposta inválida.");
  }
  if ("error" in data && typeof data.error === "string") {
    throw new Error(data.error);
  }
  return data;
}

const emptyUserForm = {
  full_name: "",
  cpf: "",
  email: "",
  phone: "",
  role: "user",
  can_view_indicators: "",
  password: "",
};

function UserManagementPage({ session, currentProfile }) {
  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [usersError, setUsersError] = React.useState("");
  const [formError, setFormError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("all");
  const [editingUser, setEditingUser] = React.useState(null);
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [form, setForm] = React.useState(emptyUserForm);
  const [saving, setSaving] = React.useState(false);
  const [busyUserId, setBusyUserId] = React.useState("");

  const loadUsers = React.useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    setUsersError("");
    try {
      const result = await invokeUserManagement({ action: "list" });
      if (!Array.isArray(result.users)) {
        throw new Error("A lista de usuários retornada pelo servidor é inválida.");
      }
      setUsers(result.users);
    } catch (error) {
      console.error("Could not load UPA user profiles.", error);
      setLoadFailed(true);
      setUsersError(await getUserManagementErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const visibleUsers = users.filter((user) => {
    const searchText = `${user.full_name} ${user.email} ${user.cpf || ""} ${user.phone || ""}`
      .toLocaleLowerCase("pt-BR");
    return (
      searchText.includes(search.toLocaleLowerCase("pt-BR").trim()) &&
      (roleFilter === "all" || user.role === roleFilter)
    );
  });
  const activeUsersCount = users.filter((user) => user.is_active).length;
  const indicatorUsersCount = users.filter(
    (user) => user.is_active && user.can_view_indicators,
  ).length;
  const adminUsersCount = users.filter(
    (user) => user.is_active && user.role === "admin",
  ).length;
  const selfInitials = currentProfile.full_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toLocaleUpperCase("pt-BR");
  const editingSelf = editingUser?.id === currentProfile.id;
  const displayCount = (value) => loadFailed ? "—" : loading ? "…" : value;

  function startCreate() {
    setEditingUser(null);
    setForm(emptyUserForm);
    setFormError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function startEdit(user) {
    setEditingUser(user);
    setForm({
      full_name: user.full_name || "",
      cpf: user.cpf || "",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role,
      can_view_indicators: user.can_view_indicators ? "yes" : "no",
      password: "",
    });
    setFormError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingUser(null);
    setForm(emptyUserForm);
    setFormError("");
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: name === "cpf" ? value.replace(/\D/g, "").slice(0, 11) : value,
    }));
  }

  async function saveUser(event) {
    event.preventDefault();
    setFormError("");
    if (!isValidCpf(form.cpf)) {
      setFormError("Informe um CPF válido com 11 dígitos.");
      return;
    }
    if (form.password && form.password.length < 12) {
      setFormError("A senha deve ter pelo menos 12 caracteres.");
      return;
    }

    setSaving(true);
    try {
      const result = await invokeUserManagement({
        action: editingUser ? "update" : "create",
        user_id: editingUser?.id,
        full_name: form.full_name,
        cpf: form.cpf,
        email: form.email,
        phone: form.phone,
        role: form.role,
        can_view_indicators: form.can_view_indicators === "yes",
        password: form.password,
      });
      if (!result.user) throw new Error("O servidor não retornou o usuário salvo.");
      setUsers((current) => {
        const remaining = current.filter((user) => user.id !== result.user.id);
        return [...remaining, result.user].sort((left, right) =>
          left.full_name.localeCompare(right.full_name, "pt-BR"),
        );
      });
      setNotice(editingUser ? "Usuário atualizado." : "Usuário criado.");
      setEditingUser(null);
      setForm(emptyUserForm);
      setIsFormOpen(false);
    } catch (error) {
      console.error("Could not save UPA user profile.", error);
      setFormError(error.message || "Não foi possível salvar o usuário.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleUserActive(user) {
    setBusyUserId(user.id);
    setUsersError("");
    setNotice("");
    try {
      const result = await invokeUserManagement({
        action: "set_active",
        user_id: user.id,
        is_active: !user.is_active,
      });
      if (!result.user) throw new Error("O servidor não retornou o usuário atualizado.");
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? result.user : item)),
      );
      setNotice(user.is_active ? "Acesso do usuário desativado." : "Acesso do usuário reativado.");
    } catch (error) {
      console.error("Could not change UPA user status.", error);
      setUsersError(error.message || "Não foi possível alterar o status do usuário.");
    } finally {
      setBusyUserId("");
    }
  }

  return (
    <main className="user-admin-page">
      <header className="user-admin-topbar">
        <Link className="user-admin-brand" to="/">
          <img src={`${baseUrl}assets/fucs-logo.jpg`} alt="" />
          <span>Fluxo UPA Central</span>
        </Link>
        <div className="user-admin-account">
          <span className="user-admin-avatar" aria-hidden="true">{selfInitials}</span>
          <div className="user-admin-account-details">
            <strong>{currentProfile.full_name}</strong>
            <small>{currentProfile.is_primary_admin ? "Administrador principal" : "Administrador"}</small>
          </div>
          <div className="user-admin-account-actions">
            <button
              className="user-admin-profile-button"
              type="button"
              onClick={() => startEdit(currentProfile)}
            >
              Editar meu perfil
            </button>
            <Link to="/">Voltar ao Fluxo UPA</Link>
          </div>
        </div>
      </header>

      <section className="user-admin-content" aria-labelledby="users-title">
        <div className="user-admin-heading">
          <div>
            <p className="user-admin-eyebrow">CONFIGURAÇÕES</p>
            <h1 id="users-title">Gerenciamento de perfis</h1>
            <p>Cadastre usuários e controle quem pode acessar os indicadores.</p>
          </div>
          <button className="user-admin-primary" type="button" onClick={startCreate}>
            + Novo usuário
          </button>
        </div>

        <section className="user-admin-summary" aria-label="Resumo de usuários">
          <article className="user-admin-summary-card">
            <span>Total de usuários</span>
            <strong>{displayCount(users.length)}</strong>
            <small>Contas cadastradas</small>
          </article>
          <article className="user-admin-summary-card">
            <span>Contas ativas</span>
            <strong>{displayCount(activeUsersCount)}</strong>
            <small>Com acesso ao portal</small>
          </article>
          <article className="user-admin-summary-card">
            <span>Acesso aos indicadores</span>
            <strong>{displayCount(indicatorUsersCount)}</strong>
            <small>Perfis ativos autorizados</small>
          </article>
          <article className="user-admin-summary-card">
            <span>Administradores</span>
            <strong>{displayCount(adminUsersCount)}</strong>
            <small>Com permissão de gestão</small>
          </article>
        </section>

        <div className="user-admin-toolbar">
          <label className="user-admin-search">
            <span className="visually-hidden">Buscar usuários</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome, e-mail, CPF ou telefone"
            />
          </label>
          <label>
            <span className="visually-hidden">Filtrar por perfil</span>
            <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
              <option value="all">Todos os perfis</option>
              <option value="admin">Administradores</option>
              <option value="user">Usuários</option>
            </select>
          </label>
          <button className="user-admin-secondary" type="button" onClick={() => void loadUsers()} disabled={loading}>
            Atualizar lista
          </button>
        </div>

        {notice && <p className="user-admin-notice" role="status">{notice}</p>}
        {usersError && <p className="user-admin-error" role="alert">{usersError}</p>}

        <div className="user-admin-table-wrap">
          <table className="user-admin-table">
            <thead>
              <tr>
                <th scope="col">Nome / e-mail</th>
                <th scope="col">CPF</th>
                <th scope="col">Telefone</th>
                <th scope="col">Perfil</th>
                <th scope="col">Indicadores</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7">Carregando usuários...</td></tr>
              ) : loadFailed ? (
                <tr><td colSpan="7">A lista não pôde ser carregada. Corrija a conexão com manage-users e tente novamente.</td></tr>
              ) : visibleUsers.length ? (
                visibleUsers.map((user) => (
                  <tr key={user.id}>
                    <td data-label="Nome / e-mail">
                      <strong>{user.full_name}</strong>
                      {user.is_primary_admin && <span className="user-admin-primary-tag">Principal</span>}
                      <small>{user.email}</small>
                    </td>
                    <td data-label="CPF">{user.cpf ? formatCpf(user.cpf) : "Não informado"}</td>
                    <td data-label="Telefone">{user.phone || "Não informado"}</td>
                    <td data-label="Perfil">
                      <span className={`user-admin-role ${user.role}`}>
                        {user.role === "admin" ? "Administrador" : "Usuário"}
                      </span>
                    </td>
                    <td data-label="Indicadores">
                      <span className={user.can_view_indicators ? "user-admin-enabled" : "user-admin-disabled"}>
                        {user.can_view_indicators ? "Acesso liberado" : "Sem acesso"}
                      </span>
                    </td>
                    <td data-label="Status">
                      <span className={user.is_active ? "user-admin-status active" : "user-admin-status inactive"}>
                        {user.is_active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td data-label="Ações">
                      <div className="user-admin-actions">
                        <button className="user-admin-text-button" type="button" onClick={() => startEdit(user)}>
                          Editar
                        </button>
                        <button
                          className="user-admin-danger-button"
                          type="button"
                          disabled={Boolean(user.is_primary_admin || user.id === session.user.id || busyUserId === user.id)}
                          onClick={() => void toggleUserActive(user)}
                        >
                          {busyUserId === user.id ? "Salvando..." : user.is_active ? "Desativar" : "Ativar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="7">Nenhum usuário corresponde à busca.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen && (
        <div className="user-admin-modal-backdrop">
          <section
            className="user-admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-form-title"
          >
            <form onSubmit={saveUser}>
              <div className="user-admin-modal-heading">
                <div>
                  <p className="user-admin-eyebrow">{editingSelf ? "MINHA CONTA" : "USUÁRIOS"}</p>
                  <h2 id="user-form-title">
                    {editingSelf ? "Editar meu perfil" : editingUser ? "Editar usuário" : "Novo usuário"}
                  </h2>
                </div>
                <button
                  className="user-admin-close"
                  type="button"
                  onClick={closeForm}
                  aria-label="Fechar formulário"
                >
                  ×
                </button>
              </div>

              <div className="user-admin-form-grid">
                <label className="user-admin-field full">
                  Nome completo *
                  <input
                    name="full_name"
                    value={form.full_name}
                    onChange={updateField}
                    required
                    minLength={3}
                    maxLength={120}
                    autoComplete="name"
                  />
                </label>
                <label className="user-admin-field">
                  CPF *
                  <input
                    name="cpf"
                    value={form.cpf}
                    onChange={updateField}
                    required
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="Somente números"
                    autoComplete="off"
                  />
                </label>
                <label className="user-admin-field">
                  Telefone *
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={updateField}
                    type="tel"
                    required
                    maxLength={32}
                    autoComplete="tel"
                    aria-describedby="user-phone-help"
                  />
                  <small id="user-phone-help">Informe o DDD e o número de contato.</small>
                </label>
                <label className="user-admin-field full">
                  E-mail / login *
                  <input
                    name="email"
                    value={form.email}
                    onChange={updateField}
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    readOnly={Boolean(editingUser?.is_primary_admin)}
                  />
                </label>
                <label className="user-admin-field">
                  Perfil *
                  <select
                    name="role"
                    value={form.role}
                    onChange={updateField}
                    required
                    disabled={Boolean(editingUser?.is_primary_admin)}
                  >
                    <option value="user">Usuário</option>
                    <option value="admin">Administrador</option>
                  </select>
                </label>
                <label className="user-admin-field">
                  Acesso aos indicadores *
                  <select
                    name="can_view_indicators"
                    value={form.can_view_indicators}
                    onChange={updateField}
                    required
                    disabled={Boolean(editingUser?.is_primary_admin)}
                  >
                    <option value="">Selecione</option>
                    <option value="no">Sem acesso</option>
                    <option value="yes">Acesso liberado</option>
                  </select>
                </label>
                <label className="user-admin-field full">
                  {editingUser ? "Nova senha (opcional)" : "Senha inicial *"}
                  <input
                    name="password"
                    value={form.password}
                    onChange={updateField}
                    type="password"
                    required={!editingUser}
                    minLength={12}
                    autoComplete="new-password"
                  />
                  <small>
                    {editingUser
                      ? "Deixe em branco para manter a senha atual."
                      : "Mínimo de 12 caracteres. Compartilhe a senha por um canal seguro."}
                  </small>
                </label>
              </div>

              {formError && <p className="user-admin-error" role="alert">{formError}</p>}

              <div className="user-admin-form-actions">
                <button
                  className="user-admin-secondary"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button className="user-admin-primary" type="submit" disabled={saving}>
                  {saving ? "Salvando..." : editingSelf ? "Salvar meu perfil" : editingUser ? "Salvar alterações" : "Criar usuário"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function ProfilePage({ session, userProfile, profileLoading, profileError }) {
  if (profileLoading) {
    return <LoadingScreen message="Carregando perfil..." />;
  }
  if (profileError || !userProfile) {
    return (
      <main className="profile-shell">
        <section className="profile-card" role="alert">
          <h1>Perfil não disponível</h1>
          <p>{profileError || "O perfil desta conta ainda não foi configurado."}</p>
          <p>
            Confirme que <code>supabase/schema.sql</code> e{" "}
            <code>supabase/profile-management.sql</code> foram executados no SQL
            Editor do Supabase e atualize esta página. O gerenciamento de usuários
            também exige publicar a função <code>manage-users</code>.
          </p>
          <Link className="profile-home-link" to="/">Voltar ao Fluxo UPA</Link>
        </section>
      </main>
    );
  }
  if (!userProfile.is_active) {
    return (
      <main className="profile-shell">
        <section className="profile-card" role="alert">
          <h1>Conta desativada</h1>
          <p>Peça a um administrador para reativar seu acesso.</p>
          <Link className="profile-home-link" to="/">Voltar ao Fluxo UPA</Link>
        </section>
      </main>
    );
  }
  if (userProfile.role === "admin") {
    return <UserManagementPage session={session} currentProfile={userProfile} />;
  }

  const fields = [
    ["E-mail de acesso", userProfile.email],
    ["CPF", userProfile.cpf ? formatCpf(userProfile.cpf) : "Não informado"],
    ["Telefone", userProfile.phone || "Não informado"],
    ["Perfil", "Usuário"],
    ["Indicadores", userProfile.can_view_indicators ? "Acesso liberado" : "Sem acesso"],
  ];

  return (
    <main className="profile-shell">
      <section className="profile-card" aria-labelledby="profile-title">
        <img
          src={`${baseUrl}assets/fucs-logo.jpg`}
          alt="Logo FUCS - Fundação Universidade de Caxias do Sul"
        />
        <p className="profile-eyebrow">FLUXO UPA CENTRAL</p>
        <h1 id="profile-title">Meu perfil</h1>
        <p className="profile-name">{userProfile.full_name}</p>
        <dl className="profile-fields">
          {fields.map(([label, value]) => (
            <div className="profile-field" key={label}>
              <dt>{label}</dt>
              <dd>{value || "Não informado"}</dd>
            </div>
          ))}
        </dl>
        <Link className="profile-home-link" to="/">Voltar ao Fluxo UPA</Link>
      </section>
    </main>
  );
}

function IndicatorsAccessRoute({ userProfile, profileLoading, profileError }) {
  if (profileLoading) {
    return <LoadingScreen message="Verificando acesso aos indicadores..." />;
  }
  if (profileError || !userProfile) {
    return <AccessDenied message="Não foi possível validar seu acesso. Confira a configuração do perfil no Supabase." />;
  }
  if (!userProfile.is_active) {
    return <AccessDenied message="Sua conta está desativada. Peça a um administrador para reativar seu acesso." />;
  }
  if (!userProfile.can_view_indicators) {
    return <AccessDenied message="Seu perfil não tem permissão para acessar os indicadores." />;
  }
  return (
    <React.Suspense fallback={<LoadingScreen message="Carregando indicadores..." />}>
      <IndicatorsPage />
    </React.Suspense>
  );
}

function AccessDenied({ message }) {
  return (
    <main className="profile-shell">
      <section className="profile-card" role="alert">
        <h1>Acesso restrito</h1>
        <p>{message}</p>
        <Link className="profile-home-link" to="/">Voltar ao Fluxo UPA</Link>
      </section>
    </main>
  );
}

function LoginPage({ onLogin, error, loading }) {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");

  function submit(event) {
    event.preventDefault();
    onLogin(email, password);
  }

  return (
    <main className="login-shell">
      <form className="login-card" onSubmit={submit}>
        <img
          src={`${baseUrl}assets/fucs-logo.jpg`}
          alt="Logo FUCS - Fundação Universidade de Caxias do Sul"
        />
        <h1>Fluxo UPA Central</h1>
        <p>Entre para acessar os sistemas e os dados dos pacientes.</p>
        <label>
          E-mail
          <input
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? "Entrando..." : "Entrar"}
        </button>
        <Link className="login-home-link" to="/">
          Voltar ao início
        </Link>
      </form>
    </main>
  );
}

function SupabaseSetup() {
  return (
    <main className="login-shell">
      <section className="login-card" role="alert">
        <h1>Configuração necessária</h1>
        <p>
          Configure a URL e a chave pública do Supabase no arquivo
          {" "}<code>.env.local</code>, aplique os scripts
          {" "}<code>supabase/schema.sql</code> e
          {" "}<code>supabase/profile-management.sql</code> e
          {" "}<code>supabase/clinical-settings.sql</code> e reinicie o projeto.
        </p>
        <p>
          Use somente a chave pública anon/publishable. Nunca coloque uma chave
          service_role neste aplicativo.
        </p>
      </section>
    </main>
  );
}

function getProfileLoadErrorMessage(error) {
  const message = typeof error?.message === "string" ? error.message : "";
  if (
    error?.code === "PGRST205" ||
    (/upa_user_profiles/i.test(message) && /schema cache/i.test(message))
  ) {
    return "O Supabase ainda não disponibilizou a tabela de perfis. Execute os scripts schema.sql e profile-management.sql no SQL Editor e confira se o schema public está exposto na Data API.";
  }
  return message || "Não foi possível validar o perfil.";
}

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = React.useState(null);
  const [userProfile, setUserProfile] = React.useState(null);
  const [profileLoading, setProfileLoading] = React.useState(false);
  const [profileError, setProfileError] = React.useState("");
  const sessionUserIdRef = React.useRef(null);
  const [authLoading, setAuthLoading] = React.useState(Boolean(supabaseConfigured));
  const [loginLoading, setLoginLoading] = React.useState(false);
  const [authError, setAuthError] = React.useState("");

  React.useEffect(() => {
    if (location.pathname === "/") {
      window.scrollTo({ top: 0 });
    }
  }, [location.pathname]);

  React.useEffect(() => {
    if (!supabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let active = true;
    clearPersistedSupabaseSession();
    clearSystemStorageCache();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (active) {
        if (event === "SIGNED_OUT") clearSystemStorageCache();
        const nextUserId = nextSession?.user?.id || null;
        if (sessionUserIdRef.current !== nextUserId) {
          sessionUserIdRef.current = nextUserId;
          setUserProfile(null);
          setProfileError("");
          setProfileLoading(Boolean(nextSession));
        }
        setSession(nextSession);
        setAuthError("");
      }
    });

    setSession(null);
    setAuthLoading(false);

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const userId = session?.user?.id;

    if (!userId || !supabase) {
      setUserProfile(null);
      setProfileError("");
      setProfileLoading(false);
      return () => {
        active = false;
      };
    }

    setProfileLoading(true);
    setProfileError("");
    supabase
      .from("upa_user_profiles")
      .select("id, email, full_name, cpf, phone, role, is_active, can_view_indicators, is_primary_admin")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error;
        if (!data) {
          throw new Error("Não existe perfil cadastrado para esta conta.");
        }
        if (active) setUserProfile(data);
      })
      .catch((error) => {
        console.error("Could not load the signed-in user's UPA profile.", error);
        if (active) {
          setUserProfile(null);
          setProfileError(getProfileLoadErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  React.useEffect(() => {
    const reloadRestoredPage = (event) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", reloadRestoredPage);
    return () => window.removeEventListener("pageshow", reloadRestoredPage);
  }, []);

  async function signIn(email, password) {
    setLoginLoading(true);
    setAuthError("");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setAuthError(error.message);
      } else if (!data.session) {
        throw new Error("O Supabase autenticou a conta sem retornar uma sessão.");
      } else {
        sessionUserIdRef.current = data.session.user.id;
        setUserProfile(null);
        setProfileError("");
        setProfileLoading(true);
        setSession(data.session);
        navigate("/", { replace: true });
      }
    } catch (error) {
      setAuthError(error.message || "Não foi possível entrar.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError(error.message);
      } else {
        clearSystemStorageCache();
      }
    } catch (error) {
      setAuthError(error.message || "Não foi possível sair do sistema.");
    }
  }

  if (!supabaseConfigured) return <SupabaseSetup />;
  if (authLoading) {
    return <LoadingScreen message="Verificando acesso..." />;
  }
  if (!session) {
    return (
      <LoginPage
        onLogin={signIn}
        error={authError}
        loading={loginLoading}
      />
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <HomePage
            onSignOut={signOut}
            canViewIndicators={Boolean(userProfile?.is_active && userProfile?.can_view_indicators)}
            isAuthenticated={Boolean(session)}
            isAdmin={userProfile?.role === "admin"}
            showSystemPreviews={Boolean(session && userProfile?.is_active)}
          />
        }
      />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route
        path="/perfil"
        element={
          <ProfilePage
            session={session}
            userProfile={userProfile}
            profileLoading={profileLoading}
            profileError={profileError}
          />
        }
      />
      <Route
        path="/indicadores"
        element={
          <IndicatorsAccessRoute
            userProfile={userProfile}
            profileLoading={profileLoading}
            profileError={profileError}
          />
        }
      />
      {Object.entries(legacyApps).map(([id, app]) => (
        <Route
          key={id}
          path={`/apps/${id}`}
          element={
            <LegacyApp
              key={id}
              app={app}
              session={session}
              userProfile={userProfile}
              profileLoading={profileLoading}
            />
          }
        />
      ))}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
