// Compatibilidade com links da antiga central em Contato.
if (/(?:^|\/)contato(?:\.html)?$/.test(location.pathname) &&
    (location.hash === "#cotacao" || new URLSearchParams(location.search).has("tipo"))) {
  location.replace("cotacao.html" + location.search);
}
document.addEventListener("DOMContentLoaded", () => {
  // Alternância de aparência: a preferência permanece salva entre páginas.
  let savedTheme = "light";
  try { savedTheme = localStorage.getItem("germax-theme") === "dark" ? "dark" : "light"; } catch {}
  document.documentElement.dataset.theme = savedTheme;
  function updateBrandLogo() {
    const logo = document.querySelector(".brand-mark img");
    if (!logo) return;
    logo.src = document.documentElement.dataset.theme === "dark"
      ? "../assets/images/logo-germax-dourado.png"
      : "../assets/images/logo-germax.png";
  }
  updateBrandLogo();
  const headerNav = document.querySelector("header .nav nav");
  if (headerNav && !document.querySelector(".theme-switch")) {
    const themeButton = document.createElement("button");
    themeButton.type = "button";
    themeButton.className = "theme-switch";
    themeButton.setAttribute("aria-label", "Alternar tema");
    themeButton.addEventListener("click", () => {
      const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = nextTheme;
      try { localStorage.setItem("germax-theme", nextTheme); } catch {}
      updateThemeButton();
      updateBrandLogo();
    });
    function updateThemeButton() {
      const dark = document.documentElement.dataset.theme === "dark";
      themeButton.innerHTML = dark ? "<span aria-hidden=\"true\">☀</span>" : "<span aria-hidden=\"true\">☾</span>";
      themeButton.title = dark ? "Mudar para fundo claro" : "Mudar para fundo escuro";
      themeButton.setAttribute("aria-label", themeButton.title);
    }
    updateThemeButton();
    const employeeLink = headerNav.querySelector('a[href*="login.html"]') || headerNav.querySelector('a[href*="funcionarios"]');
    if (employeeLink) headerNav.insertBefore(themeButton, employeeLink);
    else headerNav.appendChild(themeButton);
  }
  const year = document.querySelector(".year");
  if (year) year.textContent = new Date().getFullYear();

  const currentPage = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav nav a").forEach(link => {
    const target = link.getAttribute("href")?.split("/").pop();
    if (target === currentPage && !link.classList.contains("navbtn")) {
      link.setAttribute("aria-current", "page");
    }
  });
  setupGermaxAssistant();


  const toggle = document.querySelector(".toggle");
  const nav = document.querySelector(".nav nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    });
  }

  const slides = [...document.querySelectorAll(".hero-photo-slide")];
  const dots = [...document.querySelectorAll(".hero-controls .dot")];
  let current = 0;
  let timer;
  let paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pauseButton = document.querySelector(".carousel-pause");
  function showSlide(index) {
    if (!slides.length) return;
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => { slide.classList.toggle("active", i === current); slide.setAttribute("aria-hidden", String(i !== current)); slide.inert = i !== current; });
    dots.forEach((dot, i) => { dot.classList.toggle("active", i === current); dot.setAttribute("aria-pressed", String(i === current)); });
  }
  function restartTimer() {
    clearInterval(timer);
    if (slides.length > 1 && !paused && !document.hidden) timer = setInterval(() => showSlide(current + 1), 6500);
  }
  document.querySelector(".prev")?.addEventListener("click", () => { showSlide(current - 1); restartTimer(); });
  document.querySelector(".next")?.addEventListener("click", () => { showSlide(current + 1); restartTimer(); });
  dots.forEach((dot, i) => dot.addEventListener("click", () => { showSlide(i); restartTimer(); }));
  function updatePauseButton() {
    if (!pauseButton) return;
    pauseButton.setAttribute("aria-pressed", String(paused));
    pauseButton.setAttribute("aria-label", paused ? "Reproduzir carrossel" : "Pausar carrossel");
    pauseButton.title = pauseButton.getAttribute("aria-label");
  }
  pauseButton?.addEventListener("click", () => { paused = !paused; updatePauseButton(); restartTimer(); });
  if (slides.length) {
    showSlide(0); updatePauseButton(); restartTimer();
    document.addEventListener("visibilitychange", restartTimer);
  }

  // Campos específicos de cotação, sem alterar o contrato da API.
  const quoteDetails = document.querySelector("#quoteDetails");
  const quoteType = document.querySelector("#type");
  const quoteFields = {
    "Seguro Saúde": [
      ["Tipo de contratação", ["Individual", "Familiar", "Empresarial / PME", "MEI", "Ainda não sei"], true],
      ["Quantidade de beneficiários", "number", true],
      ["Faixas etárias dos beneficiários", "text", true, "Ex.: 2 adultos de 30–39 e 1 criança de 0–18"],
      ["Abrangência desejada", ["Regional", "Estadual", "Nacional", "A definir"]],
      ["Acomodação", ["Enfermaria", "Apartamento", "A definir"]],
      ["Coparticipação", ["Com coparticipação", "Sem coparticipação", "Quero comparar"]],
      ["Possui plano atualmente?", ["Sim", "Não", "A definir"]],
      ["Rede de atendimento preferida", "text", false, "Hospitais ou cidades de preferência"]
    ],
    "Plano Odontológico": [["Contratação", ["Individual", "Familiar", "Empresarial"], true], ["Quantidade de beneficiários", "number", true], ["Preferência de rede", "text"]],
    "Seguro Automóvel": [["Marca e modelo", "text", true, "Ex.: Toyota Corolla"], ["Ano / modelo", "text", true], ["Utilização", ["Pessoal", "Trabalho", "Aplicativo", "Comercial"]], ["Coberturas desejadas", ["Completa", "Roubo e furto", "Terceiros", "Quero orientação"]], ["Possui seguro atualmente?", ["Sim", "Não", "Renovação"]], ["Perfil do condutor", "text", false, "Ex.: faixa etária do condutor principal"]],
    "Seguro Motocicleta": [["Marca e modelo", "text", true], ["Ano / modelo", "text", true], ["Utilização", ["Pessoal", "Entrega", "Trabalho", "Lazer"]], ["Cobertura", ["Completa", "Roubo e furto", "Terceiros", "A definir"]]],
    "Seguro de Vida": [["Modalidade", ["Individual", "Familiar", "Empresarial"], true], ["Faixa etária", "text"], ["Capital segurado desejado", "text", false, "Ex.: R$ 100 mil ou a definir"], ["Proteção de interesse", ["Morte", "Invalidez", "Doenças graves", "Proteção ampla", "Quero orientação"]]],
    "Seguro Residencial": [["Tipo de imóvel", ["Casa", "Apartamento", "Outro"], true], ["Uso do imóvel", ["Próprio", "Alugado", "Temporada"]], ["Valor aproximado do imóvel e bens", "text"], ["Coberturas", ["Incêndio", "Roubo", "Danos elétricos", "Ampla", "A definir"]]],
    "Seguro Empresarial": [["Ramo de atividade", "text", true], ["Nome da empresa", "text"], ["Quantidade de funcionários", "number"], ["Valor aproximado do patrimônio", "text"], ["Proteção desejada", ["Patrimônio", "Equipamentos", "Responsabilidade civil", "Ampla", "A definir"]]],
    "Seguro Rural": [["Atividade rural", ["Agricultura", "Pecuária", "Mista", "Outra"], true], ["Área aproximada (hectares)", "text"], ["Cultura ou bens a proteger", "text", true], ["Proteção", ["Lavoura", "Máquinas", "Propriedade", "Rebanho", "A definir"]]],
    "Seguro Viagem": [["Destino", "text", true], ["Data de ida", "date", true], ["Data de volta", "date", true], ["Quantidade de viajantes", "number", true], ["Motivo da viagem", ["Turismo", "Trabalho", "Estudo", "Outro"]]],
    "Seguro Equipamentos": [["Tipo de equipamento", "text", true], ["Valor estimado", "text"], ["Utilização", "text"]],
    "Responsabilidade Civil": [["Atividade / profissão", "text", true], ["Limite de cobertura desejado", "text"]],
    "Seguro Fiança Locatícia": [["Tipo de imóvel", ["Residencial", "Comercial"], true], ["Valor mensal do aluguel", "text", true]],
    "Outros Seguros": [["O que você deseja proteger?", "text", true]],
    "Outro assunto": []
  };
  function renderQuoteFields() {
    if (!quoteDetails || !quoteType) return;
    quoteDetails.replaceChildren();
    const fields = quoteFields[quoteType.value] || [];
    fields.forEach(([label, spec, required, placeholder], i) => {
      const group = document.createElement("div");
      const caption = document.createElement("label");
      const control = document.createElement(Array.isArray(spec) ? "select" : "input");
      control.id = "quoteDetail" + i;
      control.dataset.detail = label;
      caption.htmlFor = control.id;
      caption.textContent = label + (required ? " *" : "");
      control.required = Boolean(required);
      if (Array.isArray(spec)) {
        control.add(new Option("Selecione", ""));
        spec.forEach(value => control.add(new Option(value, value)));
      } else {
        control.type = spec;
        if (spec === "number") { control.min = "1"; control.max = "100000"; control.step = "1"; }
        if (spec === "text") { control.maxLength = 120; control.placeholder = placeholder || ""; }
      }
      group.append(caption, control);
      quoteDetails.append(group);
    });
    const message = document.querySelector("#message");
    if (message) message.required = quoteType.value === "Outro assunto";
    const submit = document.querySelector("#requestForm button[type=submit]");
    if (submit) submit.textContent = quoteType.value === "Outro assunto" ? "Enviar solicitação ↗" : "Solicitar minha cotação ↗";
  }
  if (quoteDetails && quoteType) {
    const preset = {saude:"Seguro Saúde", automovel:"Seguro Automóvel", motocicleta:"Seguro Motocicleta", vida:"Seguro de Vida", residencial:"Seguro Residencial", empresarial:"Seguro Empresarial", rural:"Seguro Rural", outros:"Outros Seguros"};
    const selected = preset[new URLSearchParams(location.search).get("tipo")];
    if (selected) quoteType.value = selected;
    quoteType.addEventListener("change", renderQuoteFields);
    renderQuoteFields();
  }

  const requestForm = document.querySelector("#requestForm");
  requestForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (location.protocol === "file:") {
      const feedback = requestForm.querySelector(".form-feedback");
      feedback.textContent = "Para enviar sua solicitação à equipe GERMAX, publique o site ou inicie o servidor.";
      return;
    }
    const feedback = requestForm.querySelector(".form-feedback");
    const button = requestForm.querySelector("button[type=submit]");
    button.disabled = true;
    feedback.textContent = "Enviando...";
    try {
      const payload = Object.fromEntries(new FormData(requestForm));
      if (quoteDetails) {
        const lines = ["Cidade/UF: " + payload.city, "Canal de atendimento: " + payload.channel, "Melhor horário: " + payload.time];
        quoteDetails.querySelectorAll("[data-detail]").forEach(field => {
          if (field.value.trim()) lines.push(field.dataset.detail + ": " + field.value.trim());
        });
        if (payload.message.trim()) lines.push("Observações: " + payload.message.trim());
        lines.push("Contato autorizado pelo solicitante.");
        payload.message = lines.join("\n");
        if (payload.message.length > 3000) throw new Error("Reduza os detalhes da solicitação.");
        if (quoteType.value === "Seguro Viagem") {
          const dates = quoteDetails.querySelectorAll('input[type="date"]');
          if (dates[1].value < dates[0].value) throw new Error("A data de volta deve ser igual ou posterior à data de ida.");
        }
      }
      const response = await fetch("/api/requests", {
        method: "POST",
        credentials: "same-origin",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({name:payload.name,email:payload.email,phone:payload.phone,type:payload.type,message:payload.message})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível enviar.");
      requestForm.reset();
      renderQuoteFields();
      feedback.textContent = "Solicitação enviada! A equipe GERMAX recebeu seus dados.";
    } catch (error) {
      if (error.message.includes("Faça login")) {
        feedback.textContent = error.message + " ";
        const loginLink = document.createElement("a");
        loginLink.href = "conta.html";
        loginLink.textContent = "Entrar na minha conta";
        feedback.append(loginLink);
      } else {
        feedback.textContent = error.message;
      }
    } finally { button.disabled = false; }
  });

  const showRegister = document.querySelector("#showRegister");
  const showLogin = document.querySelector("#showLogin");
  showRegister?.addEventListener("click", () => {
    document.querySelector("#loginForm")?.classList.add("hidden");
    document.querySelector("#registerForm")?.classList.remove("hidden");
  });
  showLogin?.addEventListener("click", () => {
    document.querySelector("#registerForm")?.classList.add("hidden");
    document.querySelector("#loginForm")?.classList.remove("hidden");
  });

  async function submitAuth(form, endpoint) {
    const feedback = form.querySelector(".form-feedback");
    if (location.protocol === "file:") {
      feedback.textContent = "O login de funcionários precisa do servidor GERMAX ativo.";
      return;
    }
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    feedback.textContent = "Aguarde...";
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível concluir.");
      if (endpoint.endsWith("/login")) location.href = "/funcionarios.html";
      else { form.reset(); feedback.textContent = "Cadastro criado. Agora faça login."; }
    } catch (error) { feedback.textContent = error.message; }
    finally { button.disabled = false; }
  }
  document.querySelector("#loginForm")?.addEventListener("submit", e => {
    e.preventDefault(); submitAuth(e.currentTarget, "/api/auth/login");
  });
  document.querySelector("#registerForm")?.addEventListener("submit", e => {
    e.preventDefault(); submitAuth(e.currentTarget, "/api/auth/register");
  });

  const requestsList = document.querySelector("#requestsList");
  if (requestsList) {
    if (location.protocol === "file:") {
      requestsList.textContent = "A área de funcionários precisa do servidor GERMAX ativo.";
    } else {
      loadDashboard(requestsList);
    }
  }
  document.querySelector("#logoutButton")?.addEventListener("click", async () => {
    await fetch("/api/auth/logout", {method:"POST"});
    location.href = "/login.html";
  });

  setupCustomerAccount();
});



function easterDate(year) {
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  return new Date(year,month-1,day);
}
function secondSundayOfMay(year) {
  const date = new Date(year, 4, 1);
  date.setDate(1 + ((7 - date.getDay()) % 7) + 7);
  return date;
}
function setupCustomerAccount() {
  const login=document.querySelector("#customerLogin"), register=document.querySelector("#customerRegister"), auth=document.querySelector("#customerAuth"), profile=document.querySelector("#customerProfile");
  if(!login||!register||!auth||!profile)return;
  document.querySelector("#switchToRegister")?.addEventListener("click",()=>{login.classList.add("hidden");register.classList.remove("hidden");});
  document.querySelector("#switchToLogin")?.addEventListener("click",()=>{register.classList.add("hidden");login.classList.remove("hidden");});
  async function authSubmit(form,endpoint){
    const feedback=form.querySelector(".form-feedback"),button=form.querySelector("button[type=submit]");
    if (endpoint.endsWith("/register")) {
      const password = String(new FormData(form).get("password") || "");
      if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        feedback.textContent = "Use pelo menos 12 caracteres, com maiúscula, minúscula, número e símbolo."; return;
      }
    }
    if (location.protocol === "file:") {feedback.textContent="Para acessar sua conta, inicie o servidor GERMAX.";return;}
    button.disabled=true;feedback.textContent="Aguarde...";
    try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const data=await r.json();if(!r.ok)throw new Error(data.error||"Não foi possível continuar.");await loadCustomerProfile();}
    catch(e){feedback.textContent=e.message;}finally{button.disabled=false;}
  }
  login.addEventListener("submit",e=>{e.preventDefault();authSubmit(login,"/api/customer/login");});
  register.addEventListener("submit",e=>{e.preventDefault();authSubmit(register,"/api/customer/register");});
  async function loadCustomerProfile(){
    const r=await fetch("/api/customer/me");
    if(r.status===401){
      // A sessão pode ter ficado salva no navegador depois de uma troca/reset do banco.
      await fetch("/api/customer/logout",{method:"POST"}).catch(()=>{});
      login.querySelector(".form-feedback").textContent="Não encontramos uma conta ativa vinculada a esta sessão. Entre novamente ou crie sua conta para continuar.";
      return;
    }
    if(!r.ok){const data=await r.json();throw new Error(data.error||"Não foi possível carregar o perfil.");}
    const {customer:c}=await r.json();auth.classList.add("hidden");profile.classList.remove("hidden");
    document.querySelector("#profileGreeting").textContent=`Olá, ${c.name.split(" ")[0]}!`;
    document.querySelector("#profileEmail").value=c.email;
    const form=document.querySelector("#profileForm");
    ["name","phone","birthdate","bio"].forEach(k=>{form.elements[k].value=k==="birthdate"?(c[k]||"").slice(0,10):c[k]||"";});
    if(c.avatar_data)document.querySelector("#avatarPreview").src=c.avatar_data;
  }
  document.querySelector("#avatarFile")?.addEventListener("change",e=>{
    const file=e.target.files[0];if(!file)return;
    if(!/^image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)$/i.test(file.type)){alert("Escolha uma foto em formato de imagem compatível.");e.target.value="";return;}
    if(file.size>1024*1024){alert("Escolha uma foto de até 1 MB.");e.target.value="";return;}
    const reader=new FileReader();reader.onload=()=>{document.querySelector("#avatarPreview").src=reader.result;document.querySelector("#profileForm").dataset.avatar=reader.result;};reader.readAsDataURL(file);
  });
  document.querySelector("#profileForm")?.addEventListener("submit",async e=>{
    e.preventDefault();const form=e.currentTarget,feedback=form.querySelector(".form-feedback"),button=form.querySelector("button[type=submit]");button.disabled=true;feedback.textContent="Salvando...";
    try{const body=Object.fromEntries(new FormData(form));if(form.dataset.avatar)body.avatarData=form.dataset.avatar;
      const r=await fetch("/api/customer/me",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw new Error(data.error||"Erro ao salvar.");delete form.dataset.avatar;feedback.textContent="Perfil atualizado com sucesso!";document.querySelector("#profileGreeting").textContent=`Olá, ${data.customer.name.split(" ")[0]}!`;}
    catch(err){feedback.textContent=err.message;}finally{button.disabled=false;}
  });
  document.querySelector("#customerLogout")?.addEventListener("click",async()=>{await fetch("/api/customer/logout",{method:"POST"});location.reload();});
  if (location.protocol !== "file:") {
    loadCustomerProfile().catch(error => {
      login.querySelector(".form-feedback").textContent = error.message || "Não foi possível carregar sua conta.";
    });
  }
}

async function loadDashboard(container) {
  const feedback = document.querySelector("#dashboardFeedback");
  const more = document.querySelector("#moreRequests");
  const refresh = document.querySelector("#refreshRequests");
  const admin = document.querySelector("#adminSection");
  let cursor = null, busy = false;
  async function api(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) {
      container.replaceChildren();admin.classList.add("hidden");
      location.replace("/login.html");
      throw new Error("Sua sessão foi encerrada.");
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível concluir.");
    return data;
  }
  const json = (method,body) => ({method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  function makeCard(title, text, detail, buttonText, action) {
    const card=document.createElement("article");card.className="request-card";
    const copy=document.createElement("div");
    const h=document.createElement("h3");h.textContent=title;
    const p=document.createElement("p");p.textContent=text;
    const d=document.createElement("p");d.textContent=detail;
    copy.append(h,p,d);card.append(copy);
    if(buttonText){
      const button=document.createElement("button");button.type="button";button.className="text-button";button.textContent=buttonText;
      button.addEventListener("click",async()=>{button.disabled=true;try{await action();}catch(e){document.querySelector("#teamFeedback").textContent=e.message;}finally{button.disabled=false;}});
      card.append(button);
    }
    return card;
  }
  async function loadTeam() {
    const data=await api("/api/admin/team");
    const team=document.querySelector("#teamList"),invites=document.querySelector("#inviteList");
    team.replaceChildren();invites.replaceChildren();
    if(!data.employees.length)team.textContent="Nenhum funcionário cadastrado.";
    for(const employee of data.employees)team.append(makeCard(employee.name,employee.email,employee.active?"Acesso ativo":"Acesso revogado",employee.active?"Revogar acesso":null,async()=>{
      if(!confirm("Revogar o acesso de "+employee.name+"? As sessões serão encerradas."))return;
      await api("/api/admin/team/"+encodeURIComponent(employee.id)+"/revoke",json("PATCH",{}));await loadTeam();
      document.querySelector("#teamFeedback").textContent="Acesso revogado. O funcionário não pode mais entrar.";
    }));
    if(!data.invites.length)invites.textContent="Nenhum convite pendente.";
    for(const invite of data.invites)invites.append(makeCard(invite.email,"Expira em "+new Date(invite.expires_at).toLocaleString("pt-BR"),"Aguardando cadastro","Cancelar convite",async()=>{
      if(!confirm("Cancelar este convite?"))return;
      await api("/api/admin/invites/"+encodeURIComponent(invite.email),{method:"DELETE"});await loadTeam();
      document.querySelector("#teamFeedback").textContent="Convite cancelado.";
    }));
  }
  const inviteForm=document.querySelector("#inviteForm");
  inviteForm?.addEventListener("submit",async event=>{
    event.preventDefault();
    const button=inviteForm.querySelector("button[type=submit]"),status=inviteForm.querySelector(".form-feedback");
    button.disabled=true;status.textContent="Gerando...";
    document.querySelector("#inviteResult").classList.add("hidden");document.querySelector("#inviteOutput").value="";
    try{
      const data=await api("/api/admin/invites",json("POST",Object.fromEntries(new FormData(inviteForm))));
      inviteForm.reset();document.querySelector("#inviteOutput").value=data.code;document.querySelector("#inviteResult").classList.remove("hidden");
      status.textContent="Convite criado para "+data.email+".";await loadTeam();
    }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
  });
  document.querySelector("#copyInvite")?.addEventListener("click",async()=>{
    const field=document.querySelector("#inviteOutput");field.select();
    try{await navigator.clipboard.writeText(field.value);inviteForm.querySelector(".form-feedback").textContent="Código copiado.";}catch{inviteForm.querySelector(".form-feedback").textContent="Selecione e copie o código manualmente.";}
  });
  async function fetchRequests(append=false) {
    if(busy)return;
    busy=true;more.disabled=true;refresh.disabled=true;feedback.textContent="Carregando...";
    try{
      const data=await api("/api/requests"+(append&&cursor?"?before="+encodeURIComponent(cursor):""));
      document.querySelector("#employeeWelcome").textContent="Olá, "+data.employee.name+".";
      document.querySelector("#dashboardTitle").textContent=data.employee.role==="admin"?"Painel do administrador":"Painel da equipe";
      admin.classList.toggle("hidden",data.employee.role!=="admin");
      if(!append){container.replaceChildren();if(!data.requests.length)container.textContent="Nenhuma solicitação recebida ainda.";}
      for(const item of data.requests){
        const card=document.createElement("article");card.className="request-card";
        const details=document.createElement("div"),top=document.createElement("div"),h=document.createElement("h3"),tag=document.createElement("span"),info=document.createElement("p"),message=document.createElement("p"),date=document.createElement("p");
        top.className="request-card-top";tag.className="request-type-tag";tag.textContent=item.type;
        h.textContent=item.name;info.className="request-contact-line";info.textContent=item.email+" · "+item.phone;
        message.className="request-message";message.textContent=item.message;
        date.className="request-date";date.textContent="Recebida em "+new Date(item.created_at).toLocaleString("pt-BR");
        top.append(h,tag);details.className="request-card-details";details.append(top,info,message,date);
        const select=document.createElement("select");select.setAttribute("aria-label","Status da cotação de "+item.name);
        for(const status of ["Nova","Em atendimento","Concluída"]){const option=new Option(status,status);select.append(option);}
        select.value=item.status;let saved=item.status;
        select.addEventListener("change",async()=>{select.disabled=true;try{await api("/api/requests/"+encodeURIComponent(item.id)+"/status",json("PATCH",{status:select.value}));saved=select.value;}catch(e){select.value=saved;feedback.textContent=e.message;}finally{select.disabled=false;}});
        card.append(details,select);container.append(card);
      }
      cursor=data.nextCursor;more.classList.toggle("hidden",!cursor);
      feedback.textContent="";
      if(!append&&data.employee.role==="admin")await loadTeam();
    }catch(e){feedback.textContent=e.message;}finally{busy=false;more.disabled=false;refresh.disabled=false;}
  }
  refresh.addEventListener("click",()=>fetchRequests());
  more.addEventListener("click",()=>fetchRequests(true));
  await fetchRequests();
  // Mantém o painel atualizado quando uma nova cotação chega pelo formulário público.
  const dashboardRefreshTimer = window.setInterval(() => {
    if (!document.hidden && !busy) fetchRequests();
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !busy) fetchRequests();
  });
  window.addEventListener("pagehide", () => window.clearInterval(dashboardRefreshTimer), { once: true });
  // Sessões revogadas são rejeitadas no servidor; a tela aberta também é limpa.
  const checkSession=()=>api("/api/auth/me").catch(()=>{});
  setInterval(checkSession,30000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkSession();});
}

function setupGermaxAssistant() {
  if (document.querySelector(".germax-ai-launcher")) return;
  const launcher = document.createElement("button");
  launcher.className = "germax-ai-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "Abrir assistente GERMAX");
  launcher.innerHTML = '<img src="../assets/images/falcao-assistente-oculos.png" alt=""><span>GERMAX Inteligente</span>';
  const panel = document.createElement("section");
  panel.className = "germax-ai-panel";
  panel.setAttribute("aria-label", "Assistente virtual GERMAX");
  panel.innerHTML = `
    <div class="germax-ai-head">
      <img src="../assets/images/falcao-assistente-oculos.png" alt="">
      <div><strong>GERMAX Inteligente</strong><small>Assistente virtual</small></div>
      <button class="germax-ai-close" type="button" aria-label="Fechar">×</button>
    </div>
    <div class="germax-ai-messages" aria-live="polite">
      <div class="germax-ai-msg">Olá! Sou a GERMAX Inteligente. 🦅 Posso ajudar você a navegar pelo site, entender os tipos de seguro e explicar como pedir uma cotação. Pode perguntar!</div>
    </div>
    <div class="germax-ai-suggestions">
      <button type="button">Como funciona uma cotação?</button>
      <button type="button">O que é franquia?</button>
      <button type="button">Quais seguros existem?</button>
    </div>
    <form class="germax-ai-form"><textarea name="message" maxlength="1200" rows="1" placeholder="Digite sua dúvida..." required></textarea><button type="submit">Enviar</button></form>
    <div class="germax-ai-note">As respostas são informativas e não substituem a proposta, apólice ou orientação da equipe GERMAX. Não envie senhas ou dados bancários.</div>`;
  document.body.append(launcher, panel);
  // The assistant artwork is served from the single top-level assets/images folder.
  panel.querySelectorAll('img').forEach(img => {
    img.addEventListener('error', () => {
      img.src = '../assets/images/falcao-avatar.png';
      img.classList.add('assistant-image-fallback');
    }, { once: true });
  });
  launcher.querySelector('img')?.addEventListener('error', event => {
    event.currentTarget.src = '../assets/images/falcao-avatar.png';
  }, { once: true });
  const messages = panel.querySelector(".germax-ai-messages");
  const form = panel.querySelector("form");
  const textarea = form.querySelector("textarea");
  const history = [];
  launcher.addEventListener("click", () => panel.classList.toggle("open"));
  panel.querySelector(".germax-ai-close").addEventListener("click", () => panel.classList.remove("open"));
  panel.querySelectorAll(".germax-ai-suggestions button").forEach(button => button.addEventListener("click", () => {
    textarea.value = button.textContent; form.requestSubmit();
  }));
  function addMessage(content, role) {
    const item = document.createElement("div");
    item.className = "germax-ai-msg" + (role === "user" ? " user" : "");
    item.textContent = content;
    messages.append(item); messages.scrollTop = messages.scrollHeight;
    return item;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = textarea.value.trim();
    if (!message || form.querySelector("button").disabled) return;
    textarea.value = "";
    addMessage(message, "user");
    const pending = addMessage("Só um instante, estou preparando sua resposta...", "assistant");
    const send = form.querySelector("button");
    send.disabled = true;
    try {
      if (location.protocol === "file:") {
        throw new Error("Para conversar com a GERMAX Inteligente, abra o site pelo servidor: execute INICIAR-GERMAX.bat e acesse http://localhost:3000. Abrir o index.html diretamente não conecta ao chat.");
      }
      const response = await fetch("/api/assistant/chat", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({message, history})
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível responder.");
      pending.textContent = data.answer;
      history.push({role:"user",content:message},{role:"assistant",content:data.answer});
      if (history.length > 8) history.splice(0, history.length - 8);
    } catch (error) {
      pending.textContent = error.message;
    } finally {
      send.disabled = false; messages.scrollTop = messages.scrollHeight; textarea.focus();
    }
  });
}