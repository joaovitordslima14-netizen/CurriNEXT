import { filterJobs } from "./job-filters.js";

const state = { user: null, register: false };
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
  loadView("dashboard");
}

async function loadView(view) {
  $$(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  $$(".view").forEach((section) => { section.hidden = true; });
  const titles = { dashboard:"Dashboard", jobs:"Vagas encontradas", search:"Buscar vagas", searches:"Pesquisas salvas", resumes:"Meus currículos", profile:"Meu perfil profissional", applications:"Minhas candidaturas", platforms:"Acesso às plataformas", sources:"Integrações", history:"Histórico de pesquisas" };
  $("#pageTitle").textContent = titles[view];
  const section = $(`#${view}View`);
  if (section) section.hidden = false;
  if (view === "dashboard") await loadDashboard();
  if (view === "jobs") await loadJobs();
  if (view === "searches") await loadSearches();
  if (view === "resumes") await loadResumes();
  if (view === "profile") await loadProfile();
  if (view === "applications") await loadApplications();
  if (view === "platforms") await loadPlatforms();
  if (view === "sources") await loadSources();
  if (view === "history") await loadHistory();
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  $("#stats").innerHTML = [
    ["Oportunidades", data.opportunities],
    ["Favoritas", data.saved],
    ["Candidaturas", data.applied],
    ["Ignoradas", data.ignored],
  ].map(([label, value]) => `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  await loadJobs("#dashboardJobs", 6);
}

async function loadJobs(targetSelector = "#jobsList", limit) {
  const status = targetSelector === "#jobsList" ? $("#jobStatus").value : "";
  const data = await api(`/api/jobs?${new URLSearchParams({ ...(status ? {status}:{}), ...(limit ? {limit}:{}) })}`);
  const target = $(targetSelector);
  let jobs = data.jobs;
  if (targetSelector === "#jobsList") {
    jobs = filterJobs(jobs, {
      term: $("#jobSearch").value,
      location: $("#jobLocationFilter").value,
    });
  }
  target.innerHTML = jobs.length ? jobs.map(jobCard).join("") : `<div class="empty">Nenhuma vaga encontrada ainda. Configure uma pesquisa e atualize os resultados.</div>`;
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
      <button onclick="jobAction(${job.id},'applied')">Marcar candidatura</button>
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
  $("#searchesList").innerHTML = data.searches.length ? data.searches.map((search) => `<article class="card">
    <div><h3>${escapeHtml(search.name)}</h3><p>${escapeHtml(search.role || "Cargo não informado")} · ${escapeHtml(search.locations || "Localidades não informadas")} · ${search.period_days} dias</p></div>
    <button class="secondary" onclick="runSavedSearch(${search.id})">Executar</button>
  </article>`).join("") : `<div class="empty">Nenhuma pesquisa salva.</div>`;
}

window.runSavedSearch = async (id) => {
  try {
    const data = await api("/api/search/run", { method:"POST", body:JSON.stringify({searchId:id}) });
    toast(`${data.added} vaga(s) nova(s), ${data.found} encontrada(s)`);
  } catch (error) { toast(error.message); }
};

async function loadResumes() {
  const data = await api("/api/resumes");
  $("#resumesList").innerHTML = data.resumes.length ? data.resumes.map((resume) => `<article class="card">
    <div><h3>${escapeHtml(resume.name)} ${resume.is_primary ? "· Principal" : ""}</h3><p>${escapeHtml(resume.area || "Área não definida")} · Versão ${escapeHtml(resume.version)} · ${escapeHtml(resume.file_name)}</p></div>
    <div class="actions"><a href="/api/resumes/${resume.id}/download">Baixar</a><button onclick="setPrimary(${resume.id})">Tornar principal</button><button onclick="deleteResume(${resume.id})">Excluir</button></div>
  </article>`).join("") : `<div class="empty">Nenhum currículo cadastrado.</div>`;
}

window.setPrimary = async (id) => {
  await api(`/api/resumes/${id}/primary`, { method:"POST", body:"{}" });
  toast("Currículo principal atualizado"); await loadResumes();
};
window.deleteResume = async (id) => {
  if (!confirm("Excluir este currículo?")) return;
  await api(`/api/resumes/${id}`, { method:"DELETE" }); toast("Currículo excluído"); await loadResumes();
};

async function loadProfile() {
  const data = await api("/api/profile");
  if (!data.profile) return;
  const form = $("#profileForm");
  Object.keys(data.profile).forEach((key) => { if (form.elements[key]) form.elements[key].value = data.profile[key] || ""; });
}

async function loadApplications() {
  const data = await api('/api/jobs?status=applications');
  $("#applicationsList").innerHTML = data.jobs.length ? data.jobs.map(jobCard).join("") : `<div class="empty">Nenhuma candidatura registrada.</div>`;
}

async function loadSources() {
  const data = await api("/api/sources");
  $("#sourcesList").innerHTML = data.sources.map((source) => `<article class="card">
    <div><h3>${escapeHtml(source.name)}</h3><p>${escapeHtml(source.method)} · Status: ${escapeHtml(source.last_error ? "Erro na última execução" : source.status)} · ${source.jobs_found || 0} resultados na última execução</p></div>
    <span class="pill">${source.status === "active" ? "Ativa" : source.status === "inactive" ? "Inativa" : "Configuração pendente"}</span>
  </article>`).join("");
}

async function loadPlatforms() {
  const data = await api("/api/platforms");
  $("#platformsList").innerHTML = data.platforms.map((platform) => `<article class="card">
    <div><h3>${escapeHtml(platform.name)}</h3><p>${escapeHtml(platform.access)} ${escapeHtml(platform.oauthNote)}</p></div>
    <a class="primary portal-link" href="${escapeHtml(platform.portalUrl)}" target="_blank" rel="noopener">Abrir portal</a>
  </article>`).join("");
}

async function loadHistory() {
  const data = await api("/api/runs");
  $("#runsList").innerHTML = data.runs.length ? data.runs.map((run) => `<article class="card">
    <div><h3>Execução ${escapeHtml(run.started_at ? new Date(run.started_at).toLocaleString("pt-BR") : "")}</h3><p>${run.jobs_found || 0} encontradas · ${run.jobs_new || 0} novas${run.error ? ` · ${escapeHtml(run.error)}` : ""}</p></div>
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
$("#viewAllJobs").addEventListener("click", () => loadView("jobs"));
$("#jobSearch").addEventListener("input", () => loadJobs());
$("#jobLocationFilter").addEventListener("input", () => loadJobs());
$("#jobStatus").addEventListener("change", () => loadJobs());

$("#searchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const modalities = $$('input[name="modalities"]:checked').map((input) => input.value);
  const payload = Object.fromEntries(form.entries());
  payload.modalities = modalities;
  payload.locations = String(payload.locations || "").split(",").map((item) => item.trim()).filter(Boolean);
  payload.period_days = Number(payload.period_days);
  try {
    const data = await api("/api/searches", { method:"POST", body:JSON.stringify(payload) });
    toast("Pesquisa salva");
    if (event.submitter?.id === "runNow") {
      const run = await api("/api/search/run", { method:"POST", body:JSON.stringify({searchId:data.id, search:payload}) });
      toast(`${run.added} vaga(s) nova(s)`);
    }
  } catch (error) { toast(error.message); }
});

$("#searchPublicWeb").addEventListener("click", async () => {
  const form = new FormData($("#searchForm"));
  const params = new URLSearchParams({
    role: form.get("role") || "",
    keywords: form.get("keywords") || "",
    location: form.get("locations") || "",
  });
  try {
    const data = await api(`/api/search/web-links?${params}`);
    const container = $("#externalSearchLinks");
    container.innerHTML = data.links.length
      ? data.links.map((link) => `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener" title="${escapeHtml(link.kind)}">${escapeHtml(link.name)} · ${escapeHtml(link.kind)}</a>`).join("")
      : "<span>Preencha cargo, palavras-chave ou localização primeiro.</span>";
    container.hidden = false;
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

async function runManualSearch() {
  try {
    const run = await api("/api/search/run", { method:"POST", body:"{}" });
    toast(`${run.added} vaga(s) nova(s), ${run.found} encontrada(s)`);
    await loadDashboard();
  } catch (error) { toast(error.message); }
}
$("#runSearchHeader").addEventListener("click", runManualSearch);
$("#runNow").addEventListener("click", () => {
  const submit = new Event("submit", { bubbles:true, cancelable:true });
  Object.defineProperty(submit, "submitter", { value: $("#runNow") });
  $("#searchForm").dispatchEvent(submit);
});

init();
