const state = { user: null, register: false, savedSearches: new Map() };
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: options.body instanceof FormData ? options.headers : { "Content-Type": "application/json", ...options.headers } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Erro na requisição");
  return payload;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.hidden = false;
  setTimeout(() => { element.hidden = true; }, 2600);
}

async function init() {
  try {
    const status = await api("/api/auth/linkedin/status");
    $("#linkedinLogin").hidden = !status.configured;
  } catch {
    $("#linkedinLogin").hidden = true;
  }
  try {
    const { user } = await api("/api/auth/me");
    if (user) showApp(user);
    else if (!state.user) showAuth();
  } catch {
    if (!state.user) showAuth();
  }
}

function showAuth() {
  document.body.classList.add("auth-mode");
  $("#authView").hidden = false;
  $("#appView").hidden = true;
  $(".sidebar").style.display = "none";
  $("header").style.display = "none";
  state.user = null;
  const reason = new URLSearchParams(location.search).get("auth");
  const messages = {
    linkedin_failed: "Não foi possível concluir o login com LinkedIn. Tente novamente.",
    linkedin_cancelled: "O login com LinkedIn foi cancelado.",
    linkedin_account_conflict: "A conta LinkedIn já está associada a outra conta CurriNEXT.",
  };
  if (messages[reason]) {
    $("#authError").textContent = messages[reason];
    $("#authError").hidden = false;
    history.replaceState({}, "", location.pathname);
  }
}

function showApp(user) {
  state.user = user;
  document.body.classList.remove("auth-mode");
  $("#authView").hidden = true;
  $("#appView").hidden = false;
  $(".sidebar").style.display = "";
  $("header").style.display = "";
  loadView("search");
}

async function loadView(view) {
  $$(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  $$(".view").forEach((section) => {
    const active = section.id === `${view}View`;
    section.hidden = !active;
    section.classList.toggle("active-view", active);
  });
  const titles = { dashboard:"Dashboard", search:"Buscar vagas", searches:"Pesquisas salvas", resumes:"Meus currículos", profile:"Meu perfil profissional", history:"Histórico de pesquisas" };
  $("#pageTitle").textContent = titles[view];
  if (view === "dashboard") await loadDashboard();
  if (view === "searches") await loadSearches();
  if (view === "resumes") await loadResumes();
  if (view === "profile") await loadProfile();
  if (view === "history") await loadHistory();
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  $("#stats").innerHTML = [
    ["Oportunidades", data.opportunities],
    ["Favoritas", data.saved],
    ["Ignoradas", data.ignored],
  ].map(([label, value]) => `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  const jobs = await api("/api/jobs?limit=6");
  $("#dashboardJobs").innerHTML = jobs.jobs.length
    ? jobs.jobs.map(jobCard).join("")
    : `<div class="empty">Nenhuma oportunidade cadastrada ainda. Use Buscar vagas para pesquisar em vários portais.</div>`;
}

function jobCard(job) {
  const posted = job.posted_at ? new Date(job.posted_at).toLocaleDateString("pt-BR") : "Data de publicação não identificada";
  const reasons = (() => { try { return JSON.parse(job.compatibility_reasons || "{}"); } catch { return {}; } })();
  const reasonText = reasons.reasons?.slice(0, 3).join(", ");
  return `<article class="job-card">
    <div class="compat">${job.compatibility || 0}%</div>
    <span class="company">${escapeHtml(job.company)}</span>
    <h3>${escapeHtml(job.title)}</h3>
    <div class="meta"><span class="pill">${escapeHtml(job.source_name || "Fonte não identificada")}</span><span class="pill">${escapeHtml(job.modality || "Modalidade não informada")}</span><span class="pill">${escapeHtml(job.location || "Local não informado")}</span><span class="pill">${escapeHtml(posted)}</span></div>
    ${job.source_status === "inactive" ? `<p><strong>Fonte desativada:</strong> verifique manualmente este anúncio no site original.</p>` : ""}
    ${reasonText ? `<p><strong>Compatibilidade:</strong> ${escapeHtml(reasonText)}</p>` : ""}
    ${job.geographic_restriction ? `<p><strong>Restrição geográfica:</strong> ${escapeHtml(job.geographic_restriction)}</p>` : ""}
    <div class="actions">
      <a class="main-action" href="${escapeHtml(job.url)}" target="_blank" rel="noopener" onclick="jobAction(${job.id},'opened')">Abrir anúncio</a>
      ${job.apply_url && job.apply_url !== job.url ? `<a href="${escapeHtml(job.apply_url)}" target="_blank" rel="noopener">Candidatar-se</a>` : ""}
      ${job.recommended_resume_id ? `<a href="/api/resumes/${job.recommended_resume_id}/download">Baixar currículo</a>` : ""}
      ${job.email ? `<a href="mailto:${escapeHtml(job.email)}">Enviar e-mail</a>` : ""}
      ${job.whatsapp ? `<a href="${escapeHtml(job.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
      <button onclick="jobAction(${job.id},'saved')">Salvar vaga</button>
      <button onclick="jobAction(${job.id},'ignored')">Ignorar</button>
    </div>
  </article>`;
}

window.jobAction = async (id, action) => {
  try {
    await api(`/api/jobs/${id}/action`, { method:"POST", body:JSON.stringify({action}) });
    toast(action === "applied" ? "Candidatura registrada" : "Ação registrada");
    const active = $$(".nav-item.active")[0]?.dataset.view;
    if (active) await loadView(active);
  } catch (error) { toast(error.message); }
};

async function loadSearches() {
  const data = await api("/api/searches");
  state.savedSearches = new Map(data.searches.map((search) => [String(search.id), search]));
  $("#searchesList").innerHTML = data.searches.length ? data.searches.map((search) => `<article class="card">
    <div><h3>${escapeHtml(search.name)}</h3><p>${escapeHtml(search.role || "Cargo não informado")} · ${escapeHtml(formatLocations(search.locations) || "Localidades não informadas")} · ${search.period_days} dias</p></div>
    <div class="actions"><button class="secondary" data-use-search="${escapeHtml(search.id)}">Usar na busca</button><button class="danger-button" data-delete-search="${escapeHtml(search.id)}">Excluir</button></div>
  </article>`).join("") : `<div class="empty">Nenhuma pesquisa salva.</div>`;
}

function formatLocations(locations) {
  if (Array.isArray(locations)) return locations.join(", ");
  if (!locations) return "";
  try {
    const parsed = JSON.parse(locations);
    if (Array.isArray(parsed)) return parsed.join(", ");
  } catch {
    return String(locations);
  }
  return String(locations);
}

async function loadResumes() {
  const data = await api("/api/resumes");
  $("#resumesList").innerHTML = data.resumes.length ? data.resumes.map((resume) => `<article class="card">
    <div><h3>${escapeHtml(resume.name)} ${resume.is_primary ? "· Principal" : ""}</h3><p>${escapeHtml(resume.area || "Área não definida")} · Versão ${escapeHtml(resume.version)} · ${escapeHtml(resume.file_name)}</p></div>
    <div class="actions"><a href="/api/resumes/${resume.id}/download">Baixar</a><button onclick="setPrimary(${resume.id})">Tornar principal</button><button class="danger-button" data-delete-resume="${escapeHtml(resume.id)}">Excluir</button></div>
  </article>`).join("") : `<div class="empty">Nenhum currículo cadastrado.</div>`;
}

window.setPrimary = async (id) => {
  await api(`/api/resumes/${id}/primary`, { method:"POST", body:"{}" });
  toast("Currículo principal atualizado"); await loadResumes();
};
async function loadProfile() {
  const data = await api("/api/profile");
  if (!data.profile) return;
  const form = $("#profileForm");
  Object.keys(data.profile).forEach((key) => { if (form.elements[key]) form.elements[key].value = data.profile[key] || ""; });
}

async function loadHistory() {
  const data = await api("/api/runs");
  $("#runsList").innerHTML = data.runs.length ? data.runs.map((run) => `<article class="card">
    <div><h3>Execução ${escapeHtml(run.started_at ? new Date(run.started_at).toLocaleString("pt-BR") : "")}</h3><p>${run.jobs_found || 0} encontradas · ${run.jobs_new || 0} novas${run.error ? ` · ${escapeHtml(run.error)}` : ""}</p></div>
    <button class="danger-button" data-delete-run="${escapeHtml(run.id)}">Excluir</button>
  </article>`).join("") : `<div class="empty">Nenhuma execução registrada.</div>`;
}

$("#authSwitch").addEventListener("click", () => {
  state.register = !state.register;
  $("#authTitle").textContent = state.register ? "Criar conta" : "Entrar";
  $("#authSwitch").textContent = state.register ? "Já tenho conta" : "Criar conta";
  $("#nameField").hidden = !state.register;
  $("#authForm").elements.name.required = state.register;
  $("#authForm").elements.password.autocomplete = state.register ? "new-password" : "current-password";
});

$("#authForm").addEventListener("submit", async (event) => {
  event.preventEventDefault?.();
  event.preventDefault();
  $("#authError").hidden = true;
  const form = new FormData(event.currentTarget);
  try {
    const endpoint = state.register ? "/api/auth/register" : "/api/auth/login";
    const data = await api(endpoint, { method:"POST", body:JSON.stringify({ name:form.get("name"), email:form.get("email"), password:form.get("password") }) });
    showApp(data.user);
  } catch (error) {
    $("#authError").textContent = error.message;
    $("#authError").hidden = false;
  }
});

$("#logoutBtn").addEventListener("click", async () => { await api("/api/auth/logout", { method:"POST", body:"{}" }); showAuth(); });
$$(".nav-item").forEach((button) => button.addEventListener("click", () => loadView(button.dataset.view)));
$("#searchesList").addEventListener("click", (event) => {
  const deleteButton = event.target.closest("[data-delete-search]");
  if (deleteButton) {
    if (!confirm("Excluir esta pesquisa salva?")) return;
    api(`/api/searches/${deleteButton.dataset.deleteSearch}`, { method:"DELETE" })
      .then(async () => { toast("Pesquisa excluída"); await loadSearches(); })
      .catch((error) => toast(error.message));
    return;
  }
  const button = event.target.closest("[data-use-search]");
  if (!button) return;
  const search = state.savedSearches.get(button.dataset.useSearch);
  if (!search) return;
  const form = $("#publicSearchForm");
  form.elements.role.value = search.role || "";
  form.elements.keywords.value = [search.keywords, search.technologies].filter(Boolean).join(", ");
  form.elements.location.value = formatLocations(search.locations);
  syncPublicSearchCriteria();
  $("#searchResults").hidden = true;
  $("#searchPublicError").hidden = true;
  loadView("search");
});
$("#resumesList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-resume]");
  if (!button || !confirm("Excluir este currículo?")) return;
  try {
    await api(`/api/resumes/${button.dataset.deleteResume}`, { method:"DELETE" });
    toast("Currículo excluído");
    await loadResumes();
  } catch (error) { toast(error.message); }
});
$("#runsList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-run]");
  if (!button || !confirm("Excluir este registro do histórico?")) return;
  try {
    await api(`/api/runs/${button.dataset.deleteRun}`, { method:"DELETE" });
    toast("Registro excluído");
    await loadHistory();
  } catch (error) { toast(error.message); }
});

function syncPublicSearchCriteria() {
  const publicForm = $("#publicSearchForm");
  const savedForm = $("#searchForm");
  savedForm.elements.role.value = publicForm.elements.role.value;
  savedForm.elements.keywords.value = publicForm.elements.keywords.value;
  savedForm.elements.locations.value = publicForm.elements.location.value;
}

$("#publicSearchForm").addEventListener("input", () => {
  syncPublicSearchCriteria();
  $("#searchResults").hidden = true;
  $("#searchPublicError").hidden = true;
});

$("#publicSearchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const role = String(form.get("role") || "").trim();
  const keywords = String(form.get("keywords") || "").trim();
  const location = String(form.get("location") || "").trim();
  const error = $("#searchPublicError");
  error.hidden = true;

  if (!role && !keywords) {
    error.textContent = "Informe um cargo ou pelo menos uma palavra-chave para gerar os links.";
    error.hidden = false;
    return;
  }

  const params = new URLSearchParams({ role, keywords, location });
  try {
    const data = await api(`/api/search/web-links?${params}`);
    $("#externalSearchDescription").textContent = [role, keywords, location].filter(Boolean).join(" · ");
    $("#externalSearchCount").textContent = `${data.links.length} portais`;
    $("#externalSearchLinks").innerHTML = data.links.map((link) => `<a class="portal-card" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">
      <span class="portal-card-kind">${escapeHtml(link.kind)}</span>
      <strong>${escapeHtml(link.name)}</strong>
      <span class="portal-card-action">Abrir pesquisa <span aria-hidden="true">↗</span></span>
    </a>`).join("");
    $("#searchResults").hidden = data.links.length === 0;
    if (!data.links.length) {
      error.textContent = "Não foi possível gerar links para esses critérios. Tente alterar o cargo ou as palavras-chave.";
      error.hidden = false;
    }
  } catch (requestError) {
    error.textContent = requestError.message;
    error.hidden = false;
  }
});

$("#searchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const modalities = $$('input[name="modalities"]:checked').map((input) => input.value);
  const payload = Object.fromEntries(form.entries());
  payload.modalities = modalities;
  payload.locations = String(payload.locations || "").split(",").map((item) => item.trim()).filter(Boolean);
  payload.period_days = Number(payload.period_days);
  try {
    await api("/api/searches", { method:"POST", body:JSON.stringify(payload) });
    toast("Pesquisa salva. Você poderá reutilizá-la em Pesquisas salvas.");
  } catch (error) { toast(error.message); }
});

$("#resumeForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  form.set("is_primary", String($('input[name="is_primary"]').checked));
  try {
    await api("/api/resumes", { method:"POST", body:form });
    event.currentTarget.reset();
    toast("Currículo cadastrado");
    await loadResumes();
  } catch (error) { toast(error.message); }
});

$("#profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(event.currentTarget).entries());
  try {
    await api("/api/profile", { method:"PUT", body:JSON.stringify(payload) });
    toast("Perfil atualizado");
  } catch (error) { toast(error.message); }
});

init();
