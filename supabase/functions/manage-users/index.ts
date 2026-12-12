import { createClient } from "npm:@supabase/supabase-js@2.81.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type UserRole = "admin" | "user";
type RequestBody = Record<string, unknown>;

interface ProfileInput {
  full_name: string;
  email: string;
  cpf: string;
  phone: string | null;
  role: UserRole;
  can_view_indicators: boolean;
  password: string;
}

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is RequestBody {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readText(body: RequestBody, key: string, label: string) {
  const value = body[key];
  if (typeof value !== "string") {
    throw new ApiError(400, `${label} é obrigatório.`);
  }
  return value.trim();
}

function isValidCpf(value: string) {
  if (!/^[0-9]{11}$/.test(value) || /^([0-9])\1{10}$/.test(value)) {
    return false;
  }

  function digit(length: number) {
    let total = 0;
    for (let index = 0; index < length; index += 1) {
      total += Number(value[index]) * (length + 1 - index);
    }
    const result = (total * 10) % 11;
    return result === 10 ? 0 : result;
  }

  return digit(9) === Number(value[9]) && digit(10) === Number(value[10]);
}

function profileInput(body: RequestBody, creating: boolean): ProfileInput {
  const fullName = readText(body, "full_name", "Nome completo");
  const email = readText(body, "email", "E-mail").toLowerCase();
  const cpf = readText(body, "cpf", "CPF").replace(/\D/g, "");
  const phone = readText(body, "phone", "Telefone");
  const phoneDigits = phone.replace(/\D/g, "");
  const role = body.role;
  const canViewIndicators = body.can_view_indicators;
  const password = typeof body.password === "string" ? body.password : "";

  if (fullName.length < 3 || fullName.length > 120) {
    throw new ApiError(400, "Informe um nome completo entre 3 e 120 caracteres.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(400, "Informe um e-mail válido.");
  }
  if (!isValidCpf(cpf)) {
    throw new ApiError(400, "Informe um CPF válido com 11 dígitos.");
  }
  if (
    phone.length > 32 ||
    !/^[+0-9().\-\s]+$/.test(phone) ||
    phoneDigits.length < 8 ||
    phoneDigits.length > 15
  ) {
    throw new ApiError(400, "Informe um telefone válido com DDD e até 15 dígitos.");
  }
  if (role !== "admin" && role !== "user") {
    throw new ApiError(400, "Selecione um perfil válido.");
  }
  if (typeof canViewIndicators !== "boolean") {
    throw new ApiError(400, "Selecione o acesso aos indicadores.");
  }
  if (creating && password.length < 12) {
    throw new ApiError(400, "A senha inicial deve ter pelo menos 12 caracteres.");
  }
  if (!creating && password && password.length < 12) {
    throw new ApiError(400, "A nova senha deve ter pelo menos 12 caracteres.");
  }

  return {
    full_name: fullName,
    email,
    cpf,
    phone,
    role,
    can_view_indicators: canViewIndicators,
    password,
  };
}

function readUserId(body: RequestBody) {
  const userId = readText(body, "user_id", "Usuário");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    throw new ApiError(400, "O identificador do usuário é inválido.");
  }
  return userId;
}

async function getProfile(adminClient: ReturnType<typeof createClient>, userId: string) {
  const { data, error } = await adminClient
    .from("upa_user_profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new ApiError(500, "Não foi possível consultar o perfil.");
  if (!data) throw new ApiError(404, "O perfil solicitado não foi encontrado.");
  return data;
}

async function ensureAdminRemains(
  adminClient: ReturnType<typeof createClient>,
  target: { role: string; is_active: boolean },
  nextRole: UserRole,
  nextActive: boolean,
) {
  if (
    target.role !== "admin" ||
    !target.is_active ||
    (nextRole === "admin" && nextActive)
  ) {
    return;
  }

  const { count, error } = await adminClient
    .from("upa_user_profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin")
    .eq("is_active", true);

  if (error) throw new ApiError(500, "Não foi possível validar os administradores ativos.");
  if ((count || 0) <= 1) {
    throw new ApiError(409, "O último administrador ativo não pode ser desativado ou rebaixado.");
  }
}

async function removePartiallyCreatedUser(
  adminClient: ReturnType<typeof createClient>,
  userId: string,
  cause: string,
) {
  const { error } = await adminClient.auth.admin.deleteUser(userId, false);
  if (error) {
    console.error("Could not roll back a partially created UPA user.", error);
    throw new ApiError(
      500,
      "A conta foi criada, mas a configuração do perfil falhou. Procure um administrador do Supabase.",
    );
  }
  throw new ApiError(500, cause);
}

async function handleRequest(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) throw new ApiError(401, "Faça login para continuar.");

    let bodyValue: unknown;
    try {
      bodyValue = await request.json();
    } catch {
      throw new ApiError(400, "O corpo da solicitação não é um JSON válido.");
    }
    if (!isRecord(bodyValue)) {
      throw new ApiError(400, "O corpo da solicitação é inválido.");
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new ApiError(500, "As variáveis do Supabase não estão configuradas na Edge Function.");
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data: userData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !userData.user) {
      throw new ApiError(401, "A sessão expirou. Entre novamente.");
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data: caller, error: callerError } = await adminClient
      .from("upa_user_profiles")
      .select("role, is_active")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (callerError) {
      throw new ApiError(500, "Não foi possível validar as permissões do administrador.");
    }
    if (!caller || caller.role !== "admin" || !caller.is_active) {
      throw new ApiError(403, "Somente administradores ativos podem gerenciar usuários.");
    }

    const action = bodyValue.action;
    if (action === "list") {
      const { data: users, error } = await adminClient
        .from("upa_user_profiles")
        .select(
          "id, email, full_name, cpf, phone, role, is_active, can_view_indicators, is_primary_admin, created_at",
        )
        .order("full_name", { ascending: true });

      if (error) throw new ApiError(500, "Não foi possível carregar os usuários.");
      return jsonResponse({ users: users || [] });
    }

    if (action === "create") {
      const profile = profileInput(bodyValue, true);
      const { data: authData, error: createError } = await adminClient.auth.admin.createUser({
        email: profile.email,
        password: profile.password,
        email_confirm: true,
      });

      if (createError || !authData.user) {
        throw new ApiError(400, createError?.message || "Não foi possível criar a conta.");
      }

      const { data: newProfile, error: profileError } = await adminClient
        .from("upa_user_profiles")
        .insert({
          id: authData.user.id,
          email: profile.email,
          full_name: profile.full_name,
          cpf: profile.cpf,
          phone: profile.phone,
          role: profile.role,
          is_active: true,
          can_view_indicators: profile.can_view_indicators,
          created_by: userData.user.id,
          updated_by: userData.user.id,
        })
        .select(
          "id, email, full_name, cpf, phone, role, is_active, can_view_indicators, is_primary_admin, created_at",
        )
        .single();

      if (profileError || !newProfile) {
        await removePartiallyCreatedUser(
          adminClient,
          authData.user.id,
          profileError?.message || "Não foi possível criar o perfil do usuário.",
        );
      }

      const { error: authorizationError } = await adminClient
        .from("upa_authorized_users")
        .upsert({ user_id: authData.user.id, enabled: true });

      if (authorizationError) {
        await removePartiallyCreatedUser(
          adminClient,
          authData.user.id,
          authorizationError.message,
        );
      }

      return jsonResponse({ user: newProfile }, 201);
    }

    if (action === "update") {
      const userId = readUserId(bodyValue);
      const profile = profileInput(bodyValue, false);
      const existing = await getProfile(adminClient, userId);

      if (existing.is_primary_admin && (
        profile.email !== existing.email ||
        profile.role !== "admin" ||
        !profile.can_view_indicators
      )) {
        throw new ApiError(403, "O perfil principal não pode perder sua conta, função ou acesso aos indicadores.");
      }
      if (userId === userData.user.id && profile.role !== "admin") {
        throw new ApiError(403, "Você não pode remover sua própria função de administrador.");
      }
      await ensureAdminRemains(adminClient, existing, profile.role, existing.is_active);

      const { password, ...profileFields } = profile;
      const { error: profileUpdateError } = await adminClient
        .from("upa_user_profiles")
        .update({
          ...profileFields,
          updated_by: userData.user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (profileUpdateError) {
        throw new ApiError(400, profileUpdateError.message);
      }

      const authUpdates: { email?: string; email_confirm?: boolean; password?: string } = {};
      if (profile.email !== existing.email) {
        authUpdates.email = profile.email;
        authUpdates.email_confirm = true;
      }
      if (password) authUpdates.password = password;

      if (Object.keys(authUpdates).length > 0) {
        const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(
          userId,
          authUpdates,
        );
        if (authUpdateError) {
          const { error: rollbackError } = await adminClient
            .from("upa_user_profiles")
            .update({
              email: existing.email,
              full_name: existing.full_name,
              cpf: existing.cpf,
              phone: existing.phone,
              role: existing.role,
              can_view_indicators: existing.can_view_indicators,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userId);

          if (rollbackError) {
            console.error("Could not roll back a failed UPA profile update.", rollbackError);
            throw new ApiError(
              500,
              "A autenticação falhou e não foi possível reverter todos os dados do perfil.",
            );
          }
          throw new ApiError(400, authUpdateError.message);
        }
      }

      const updatedProfile = await getProfile(adminClient, userId);
      return jsonResponse({ user: updatedProfile });
    }

    if (action === "set_active") {
      const userId = readUserId(bodyValue);
      const isActive = bodyValue.is_active;
      if (typeof isActive !== "boolean") {
        throw new ApiError(400, "O estado ativo/inativo é obrigatório.");
      }

      const existing = await getProfile(adminClient, userId);
      if (existing.is_primary_admin && !isActive) {
        throw new ApiError(403, "O perfil principal não pode ser desativado.");
      }
      if (userId === userData.user.id && !isActive) {
        throw new ApiError(403, "Você não pode desativar sua própria conta de administrador.");
      }
      await ensureAdminRemains(adminClient, existing, existing.role, isActive);

      const { error: profileUpdateError } = await adminClient
        .from("upa_user_profiles")
        .update({
          is_active: isActive,
          updated_by: userData.user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);
      if (profileUpdateError) {
        throw new ApiError(400, profileUpdateError.message);
      }

      const { error: accessUpdateError } = await adminClient
        .from("upa_authorized_users")
        .upsert({ user_id: userId, enabled: isActive });

      if (accessUpdateError) {
        const { error: rollbackError } = await adminClient
          .from("upa_user_profiles")
          .update({
            is_active: existing.is_active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", userId);

        if (rollbackError) {
          console.error("Could not roll back a failed UPA access update.", rollbackError);
          throw new ApiError(500, "Não foi possível concluir nem reverter a alteração de acesso.");
        }
        throw new ApiError(400, accessUpdateError.message);
      }

      return jsonResponse({ user: await getProfile(adminClient, userId) });
    }

    throw new ApiError(400, "Ação de gerenciamento inválida.");
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    console.error("Unexpected error while managing UPA users.", error);
    return jsonResponse({ error: "Ocorreu um erro ao gerenciar usuários." }, 500);
  }
}

Deno.serve(handleRequest);
